import { after } from "next/server";
import { z } from "zod";
import { normalizeUpiRef } from "@/booking/input";
import { checkHoldProof, checkOrigin, clientKey, jsonBody, limit, OBJECT_ID, reply } from "@/server/bookings/http";
import { bookingOpen } from "@/server/bookings/open";
import { confirmBooking } from "@/server/bookings/repository";
import { sendBookingEmails } from "@/server/bookings/tick";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const Body = z
  .object({
    upiRef: z.string().max(40).transform((v, ctx) => {
      const ref = normalizeUpiRef(v);
      if (!ref) ctx.addIssue({ code: "custom", message: "upiRef" });
      return ref ?? "";
    }),
    source: z.enum(["ocr", "typed"]),
  })
  .strict();

const EMAIL_CAP_MS = 10_000;

/** Sends the booking's emails after the response, for at most 10 s; the scheduled tick retries what is left. */
function emailsAfterResponse(id: string) {
  after(() =>
    Promise.race([sendBookingEmails(id), new Promise<void>((resolve) => setTimeout(resolve, EMAIL_CAP_MS).unref())]),
  );
}

const doneUrl = (token: string) => `/book/done/${token}`;

/** Confirms the booking with its UPI transaction ID and returns the confirmation page's address. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!bookingOpen()) return reply(503, { reason: "off" });
  const denied = await checkOrigin(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!OBJECT_ID.test(id)) return reply(404, { reason: "not-found" });
  const noProof = checkHoldProof(request, id);
  if (noProof) return noProof;

  try {
    const db = await getBookingsDb();
    const limited = await limit(db, "confirm", clientKey(request), 20);
    if (limited) return limited;
    const parsed = Body.safeParse(await jsonBody(request));
    if (!parsed.success) return reply(400, { reason: "invalid" });

    const r = await confirmBooking(db, id, parsed.data.upiRef, parsed.data.source, Date.now());
    if (r.ok) {
      emailsAfterResponse(id);
      return reply(200, { doneUrl: doneUrl(r.token) });
    }
    switch (r.reason) {
      case "taken-late":
        // The owner is emailed to refund the late payment
        emailsAfterResponse(id);
        return reply(409, { reason: r.reason });
      case "not-found":
        return reply(404, { reason: r.reason });
      default:
        return reply(409, { reason: r.reason });
    }
  } catch {
    console.error("book/confirm: failed");
    return reply(503, { reason: "down" });
  }
}
