import { z } from "zod";
import { EMAIL_MAX, NAME_MAX, normalizePhone } from "@/booking/input";
import { priceFor, validateSelection } from "@/booking/rules";
import { StationIdSchema } from "@/content/schema";
import { checkOrigin, clientKey, holdCookie, jsonBody, limit, reply } from "@/server/bookings/http";
import { bookingOpen, QR_PUBLIC_PATH } from "@/server/bookings/open";
import { holdBooking } from "@/server/bookings/repository";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const Body = z
  .object({
    station: StationIdSchema,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    start: z.number().int(),
    hours: z.number().int().min(1).max(4),
    name: z.string().trim().min(1).max(NAME_MAX),
    phone: z.string().max(40).transform((p, ctx) => {
      const e164 = normalizePhone(p);
      if (!e164) ctx.addIssue({ code: "custom", message: "phone" });
      return e164 ?? "";
    }),
    email: z.string().trim().max(EMAIL_MAX).pipe(z.email()),
  })
  .strict();

function upiLink(upiId: string | undefined, upiName: string | undefined, amount: number, ref: string): string | null {
  if (!upiId) return null;
  const q = [
    `pa=${encodeURIComponent(upiId)}`,
    `pn=${encodeURIComponent(upiName ?? "Bisaat Club")}`,
    `am=${amount}`,
    "cu=INR",
    `tn=${encodeURIComponent(ref)}`,
  ];
  return `upi://pay?${q.join("&")}`;
}

/** Holds the hours for the booking's hold time and creates the booking. Nothing is held on any failure. */
export async function POST(request: Request): Promise<Response> {
  if (!bookingOpen()) return reply(503, { reason: "off" });
  const denied = await checkOrigin(request);
  if (denied) return denied;
  try {
    const db = await getBookingsDb();
    const key = clientKey(request);
    const limited = await limit(db, "hold", key, 20);
    if (limited) return limited;

    const parsed = Body.safeParse(await jsonBody(request));
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "body")))];
      return reply(400, { reason: "invalid", fields });
    }
    const input = parsed.data;
    const now = Date.now();
    const { settings, prices } = (await getSiteContent()).content;
    const sel = validateSelection(settings, input, now);
    if (!sel.ok) return reply(400, { reason: sel.reason });
    const amount = priceFor(prices, input.station, input.date, sel.hours.length);

    const r = await holdBooking(
      db,
      {
        station: input.station,
        date: input.date,
        hours: sel.hours,
        amount,
        customer: { name: input.name, phone: input.phone, email: input.email },
        ipKey: key,
        holdMinutes: settings.booking.holdMinutes,
      },
      now,
    );
    if (!r.ok) {
      return r.reason === "taken" ? reply(409, { reason: "taken", hours: r.hours }) : reply(429, { reason: r.reason });
    }
    return reply(
      201,
      {
        id: r.id,
        ref: r.ref,
        amount,
        holdExpiresAt: r.holdExpiresAt.toISOString(),
        upi: { qr: QR_PUBLIC_PATH, link: upiLink(settings.upiId, settings.upiName, amount, r.ref) },
      },
      { "Set-Cookie": holdCookie(request, r.id) },
    );
  } catch {
    console.error("book/hold: failed");
    return reply(503, { reason: "down" });
  }
}
