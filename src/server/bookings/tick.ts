import "server-only";
import type { Db } from "mongodb";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";
import { ConfigError } from "@/server/errors";
import { siteUrl } from "@/server/site-url";
import { confirmationEmail, latePaymentOwnerEmail, ownerEmail, reminderEmail, type EmailContent } from "./emails";
import { mailConfigured, sendMail, type MailMessage } from "./mailer";
import {
  claimEmail, dueEmails, expireHolds, getById, getToken, markEmail, markScreenshotDeleted, purgeOld,
  type BookingView, type EmailKind,
} from "./repository";
import { deleteScreenshot, getScreenshot } from "./screenshots";
import { localStandInsAllowed } from "./standins";

// Logs carry the booking reference only, never a name, address, number or error text.

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

async function screenshotAttachment(b: BookingView): Promise<MailMessage["attachments"]> {
  if (!b.screenshotPath) return undefined;
  try {
    const shot = await getScreenshot(b.screenshotPath);
    if (!shot) return undefined;
    const content = Buffer.isBuffer(shot.body) ? shot.body : Buffer.from(await new Response(shot.body as ReadableStream).arrayBuffer());
    return [{ filename: `${b.ref}.webp`, content, contentType: shot.contentType }];
  } catch {
    console.error(`bookings: screenshot for ${b.ref} could not be attached`);
    return undefined;
  }
}

function ownerAddress(): string {
  const to = process.env.OWNER_EMAIL?.trim();
  if (to) return to;
  if (!localStandInsAllowed()) throw new ConfigError("OWNER_EMAIL is not set");
  return "owner@bisaat.invalid";
}

/** The customer has no usable address: retrying cannot help, so the email is skipped. */
class NoAddress extends Error {}

async function compose(db: Db, b: BookingView, kind: EmailKind): Promise<MailMessage> {
  const { content } = await getSiteContent();
  const { settings, prices } = content;
  const base = await siteUrl();
  let to: string;
  let mail: EmailContent;
  let attachments: MailMessage["attachments"];
  if (kind === "owner") {
    to = ownerAddress();
    mail =
      b.status === "expired"
        ? latePaymentOwnerEmail(b, settings, prices)
        : ownerEmail(b, settings, new URL("/admin", base).toString(), prices);
    attachments = await screenshotAttachment(b);
  } else {
    const email = b.customer.email;
    if (!email || !EMAIL.test(email)) throw new NoAddress();
    to = email;
    if (kind === "reminder") mail = reminderEmail(b, settings, prices);
    else {
      const token = await getToken(db, b.id);
      mail = confirmationEmail(b, settings, new URL(token ? `/book/done/${token}` : "/book", base).toString(), prices);
    }
  }
  return { to, ...mail, attachments };
}

/** Whether this email is still wanted: a booking reversed since it was queued gets none. */
function wanted(b: BookingView, kind: EmailKind): boolean {
  if (kind === "owner") return b.status === "confirmed" || (b.status === "expired" && b.flags.includes("late-payment"));
  return b.status === "confirmed";
}

async function sendOne(db: Db, id: string, kind: EmailKind, now: number): Promise<"sent" | "failed" | "skipped"> {
  const b = await getById(db, id);
  if (!b || !wanted(b, kind)) return "skipped";
  // Only the sender that wins the claim sends: the confirm route and a tick can run at the same moment.
  if (!(await claimEmail(db, id, kind, now))) return "skipped";
  let state: "sent" | "failed" | "skipped" = "sent";
  try {
    // Email is optional: with no Gmail set up the email is recorded as skipped, not retried.
    if (mailConfigured()) await sendMail(await compose(db, b, kind));
    else state = "skipped";
  } catch (e) {
    state = e instanceof NoAddress ? "skipped" : "failed";
    console.error(`bookings: ${kind} email for ${b.ref} ${state === "skipped" ? "has no usable address" : "failed"}`);
  }
  try {
    await markEmail(db, id, kind, state);
  } catch {
    console.error(`bookings: could not record the ${kind} email state for ${b.ref}`);
  }
  return state;
}

/**
 * Sends the confirmation and owner emails for a booking now (the owner email becomes the late-payment refund
 * notice for an expired booking), marking each sent or failed; the tick retries failures. Never throws.
 */
export async function sendBookingEmails(id: string, now: number = Date.now()): Promise<void> {
  try {
    const db = await getBookingsDb();
    await sendOne(db, id, "confirmation", now);
    await sendOne(db, id, "owner", now);
  } catch {
    console.error("bookings: could not send the booking emails");
  }
}

export type TickResult = { expired: number; sent: number; failed: number; purged: number };

/** One scheduled run: release lapsed holds, send what is due, purge old data. Idempotent. */
export async function runTick(now: number): Promise<TickResult> {
  const db = await getBookingsDb();
  const expired = await expireHolds(db, now);
  let sent = 0;
  let failed = 0;
  for (const { id, kind } of await dueEmails(db, now)) {
    const r = await sendOne(db, id, kind, now);
    if (r === "sent") sent++;
    else if (r === "failed") failed++;
  }
  const { purged, screenshots } = await purgeOld(db, now);
  for (const { id, path } of screenshots) {
    try {
      await deleteScreenshot(path);
      await markScreenshotDeleted(db, id);
    } catch {
      console.error("bookings: a screenshot past retention could not be deleted; will retry");
    }
  }
  return { expired, sent, failed, purged };
}
