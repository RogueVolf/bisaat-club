import { after } from "next/server";
import { z } from "zod";
import { EMAIL_MAX, NAME_MAX, normalizePhone } from "@/booking/input";
import { istHourNow, istToday } from "@/booking/rules";
import { StationIdSchema } from "@/content/schema";
import { adminGate, adminReply } from "@/server/admin/http";
import { jsonBody } from "@/server/bookings/http";
import { adminAddBooking } from "@/server/bookings/repository";
import { sendBookingEmails } from "@/server/bookings/tick";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far ahead the owner can add a booking. */
const AHEAD_DAYS = 90;
const NOTE_MAX = 200;

/** A real calendar day as YYYY-MM-DD. */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => {
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
});

/** An Indian mobile (stored as +91…) or any international number written with its + and country code. */
function phone(raw: string): string | null {
  const indian = normalizePhone(raw);
  if (indian) return indian;
  const compact = raw.trim().replace(/[\s()-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}

const optionalText = (max: number) =>
  z.string().max(max).optional().transform((v) => v?.trim() || undefined);

const Body = z
  .object({
    station: StationIdSchema,
    date: isoDate,
    start: z.number().int().min(0).max(23),
    hours: z.number().int().min(1).max(12),
    name: z.string().trim().min(1).max(NAME_MAX),
    phone: z.string().max(40).optional().transform((v, ctx) => {
      if (!v?.trim()) return undefined;
      const p = phone(v);
      if (!p) ctx.addIssue({ code: "custom", message: "phone" });
      return p ?? undefined;
    }),
    email: z.string().trim().max(EMAIL_MAX).optional().transform((v) => v || undefined).pipe(z.email().optional()),
    note: optionalText(NOTE_MAX),
    amount: z.number().int().min(0).max(1_000_000).optional(),
  })
  .strict();

const EMAIL_CAP_MS = 10_000;

/**
 * The owner adds a booking (a walk-in, a phone booking, or hours closed for maintenance): confirmed at once, the
 * hours blocked. The customer is emailed only when an address is given; the scheduled tick retries what is left.
 */
export async function POST(request: Request): Promise<Response> {
  const denied = await adminGate(request, { write: true });
  if (denied) return denied;
  const parsed = Body.safeParse(await jsonBody(request));
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "body")))];
    return adminReply(400, { reason: "invalid", fields });
  }
  const input = parsed.data;
  const now = Date.now();

  try {
    const { settings } = (await getSiteContent()).content;
    const { firstHour, lastHour } = settings.booking;
    const today = istToday(now);
    const last = new Date(Date.parse(`${today}T00:00:00Z`) + AHEAD_DAYS * DAY_MS).toISOString().slice(0, 10);
    if (input.date < today || input.date > last) return adminReply(400, { reason: "invalid", fields: ["date"] });
    // The last hour played ends by lastHour + 1; today, the hour under way may still be added (a walk-in)
    const end = input.start + input.hours - 1;
    const tooEarly = input.start < firstHour || (input.date === today && input.start < istHourNow(now));
    if (tooEarly || end > lastHour) return adminReply(400, { reason: "invalid", fields: ["start"] });

    const r = await adminAddBooking(
      await getBookingsDb(),
      {
        station: input.station,
        date: input.date,
        hours: Array.from({ length: input.hours }, (_, i) => input.start + i),
        name: input.name,
        ...(input.phone ? { phone: input.phone } : {}),
        ...(input.email ? { email: input.email } : {}),
        ...(input.note ? { note: input.note } : {}),
        ...(input.amount !== undefined ? { amount: input.amount } : {}),
      },
      now,
    );
    if (!r.ok) return adminReply(409, { reason: "taken", hours: r.hours });
    if (input.email) {
      const id = r.id;
      after(() =>
        Promise.race([sendBookingEmails(id), new Promise<void>((resolve) => setTimeout(resolve, EMAIL_CAP_MS).unref())]),
      );
    }
    return adminReply(201, { id: r.id });
  } catch {
    console.error("admin/bookings: failed");
    return adminReply(503, { reason: "down" });
  }
}
