import { z } from "zod";
import { bookableDates, startHours } from "@/booking/rules";
import { reply } from "@/server/bookings/http";
import { bookingOpen } from "@/server/bookings/open";
import { availability } from "@/server/bookings/repository";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const Query = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict();

/** Which start hours are taken on a day, per station. Hours only: never anything about who booked. */
export async function GET(request: Request): Promise<Response> {
  if (!bookingOpen()) return reply(503, { reason: "off" });
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return reply(400, { reason: "date" });
  const { date } = parsed.data;
  const now = Date.now();
  const { settings } = (await getSiteContent()).content;
  if (!bookableDates(settings, now).includes(date)) return reply(400, { reason: "date" });
  try {
    const taken = await availability(await getBookingsDb(), date, now);
    return reply(200, { date, taken, startHours: startHours(settings, date, now) });
  } catch {
    console.error("book/availability: lookup failed");
    return reply(503, { reason: "down" });
  }
}
