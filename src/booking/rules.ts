// Pure booking rules: no server imports, safe for client and server.
import type { PriceItem, Settings, StationId } from "@/content/schema";

export type { StationId };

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
  if (!stations.some((s) => s === sel.station)) return { ok: false, reason: "station" };
  if (!bookableDates(settings, now).includes(sel.date)) return { ok: false, reason: "date" };
  if (!Number.isInteger(sel.start) || !Number.isInteger(sel.hours) || sel.hours < 1 || sel.hours > MAX_HOURS) {
    return { ok: false, reason: "hours" };
  }
  // The last hour played ends by lastHour + 1.
  if (sel.start < firstHour || sel.start + sel.hours - 1 > lastHour) return { ok: false, reason: "hours" };
  if (sel.date === istToday(now) && sel.start <= istHourNow(now)) return { ok: false, reason: "past" };
  return { ok: true, hours: Array.from({ length: sel.hours }, (_, i) => sel.start + i) };
}

/**
 * The bookable stations: their names, and the price items that hold their rates, in order of preference. Both sim
 * rigs share the "sim-rig" price; "ps5-sim" and "xbox-sim" are the older separate items, used if "sim-rig" is absent.
 */
export const STATIONS: Record<StationId, { name: string; detail: string; priceIds: string[] }> = {
  "ps5-couch": { name: "PS5 couch station", detail: "up to 4 players", priceIds: ["ps5-couch"] },
  "ps5-sim": { name: "PS5 sim rig", detail: "Thrustmaster T248R wheel", priceIds: ["sim-rig", "ps5-sim"] },
  "xbox-sim": { name: "Xbox sim rig", detail: "Logitech G920 wheel", priceIds: ["sim-rig", "xbox-sim"] },
};

/** The price item that holds a station's rates, or undefined. */
export function stationPrice(prices: PriceItem[], station: StationId): PriceItem | undefined {
  for (const id of STATIONS[station]?.priceIds ?? [station]) {
    const item = prices.find((p) => p.id === id);
    if (item) return item;
  }
  return undefined;
}

/** Weekday or weekend hourly rate times hours, in rupees. */
export function priceFor(prices: PriceItem[], station: StationId, date: string, hourCount: number): number {
  const item = stationPrice(prices, station);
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

/** How many of each station the club has. A station-hour is taken only when all of them are booked or held. */
export const STATION_UNITS: Record<StationId, number> = { "ps5-couch": 2, "ps5-sim": 1, "xbox-sim": 1 };

export function unitsOf(station: StationId): number {
  return STATION_UNITS[station] ?? 1;
}

export function lockId(station: string, date: string, hour: number): string {
  return `${station}:${date}:${hour}`;
}

/**
 * The lock ids for one station-hour, one per unit: the first is lockId() (as before stations had units), the
 * rest `<lockId>:2`, `<lockId>:3`... The staff assign the actual unit at the club.
 */
export function unitLockIds(station: StationId, date: string, hour: number): string[] {
  const base = lockId(station, date, hour);
  return Array.from({ length: unitsOf(station) }, (_, k) => (k === 0 ? base : `${base}:${k + 1}`));
}
