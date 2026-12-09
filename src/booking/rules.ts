// Pure booking rules: no server imports, safe for client and server.
import type { PriceItem, Settings } from "@/content/schema";

export type StationId = "ps5-couch" | "ps5-sim" | "xbox-sim";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_HOURS = 4;

/** A shifted Date whose UTC fields read as IST wall-clock time. */
const ist = (now: number) => new Date(now + IST_OFFSET_MS);

export function istToday(now: number): string {
  return ist(now).toISOString().slice(0, 10);
}

export function istHourNow(now: number): number {
  return ist(now).getUTCHours();
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function isWeekend(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
}

/** From the later of today and opensOn, to windowDays after today, inclusive. */
export function bookableDates(settings: Settings, now: number): string[] {
  const today = istToday(now);
  const { opensOn, windowDays } = settings.booking;
  const first = opensOn > today ? opensOn : today;
  const last = addDays(today, windowDays);
  const out: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) out.push(d);
  return out;
}

export function startHours(settings: Settings, date: string, now: number): number[] {
  const { firstHour, lastHour } = settings.booking;
  const from = date === istToday(now) ? Math.max(firstHour, istHourNow(now) + 1) : firstHour;
  const out: number[] = [];
  for (let h = from; h <= lastHour; h++) out.push(h);
  return out;
}

export type Selection = { station: string; date: string; start: number; hours: number };
export type SelectionResult =
  | { ok: true; hours: number[] }
  | { ok: false; reason: "station" | "date" | "hours" | "past" };

export function validateSelection(settings: Settings, sel: Selection, now: number): SelectionResult {
  const { stations, firstHour, lastHour } = settings.booking;
  if (!stations.includes(sel.station)) return { ok: false, reason: "station" };
  if (!bookableDates(settings, now).includes(sel.date)) return { ok: false, reason: "date" };
  if (!Number.isInteger(sel.start) || !Number.isInteger(sel.hours) || sel.hours < 1 || sel.hours > MAX_HOURS) {
    return { ok: false, reason: "hours" };
  }
  // The last hour played ends by lastHour + 1.
  if (sel.start < firstHour || sel.start + sel.hours - 1 > lastHour) return { ok: false, reason: "hours" };
  if (sel.date === istToday(now) && sel.start <= istHourNow(now)) return { ok: false, reason: "past" };
  return { ok: true, hours: Array.from({ length: sel.hours }, (_, i) => sel.start + i) };
}

/** Weekday or weekend hourly rate times hours, in rupees. */
export function priceFor(prices: PriceItem[], station: StationId, date: string, hourCount: number): number {
  const item = prices.find((p) => p.id === station);
  const rate = item ? (isWeekend(date) ? item.weekendRate : item.weekdayRate) : null;
  if (rate == null) throw new Error(`No rate for ${station}`);
  return rate * hourCount;
}

export function slotEnd(start: number, hours: number): number {
  return start + hours;
}

export function formatHour(h: number): string {
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`;
}

export function lockId(station: string, date: string, hour: number): string {
  return `${station}:${date}:${hour}`;
}
