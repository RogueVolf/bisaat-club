import { STATIONS } from "@/booking/rules";
export function formatCountdown(openingAt: string, now: number): string {
  const m = Math.max(0, Math.floor((Date.parse(openingAt) - now) / 60000));
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h ${m % 60}m to go`;
}

/** True from the opening minute onwards. */
export function isOpen(openingAt: string, now: number): boolean {
  return now >= Date.parse(openingAt);
}

export function formatOpensLabel(openingAt: string, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(new Date(openingAt));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `Opens ${get("weekday")} ${get("day")} ${get("month")}`;
}

/** Text of a zone card's page link ("More about Sim rigs →"); the server render and the controller share it. */
export function moreLabel(zone: { spotLabel: string | null; title: string }): string {
  return `More about ${zone.spotLabel ?? zone.title} →`;
}

/** A phone number for display: Indian mobiles as "+91 99452 05694", anything else unchanged. */
export function formatPhone(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}

/** The station's short name for customers and the owner ("PS5 couch station"). */
export function stationName(id: string): string {
  return (STATIONS as Record<string, { name: string } | undefined>)[id]?.name ?? id;
}

/**
 * The address on one line, the same on every page and email:
 * "5th Floor, Gold Mani Business Center, 39/1, Coles Road, Frazer Town, Bangalore, Karnataka 560005".
 */
export function fullAddress(a: { line1: string; street: string; locality: string; city: string; region: string; postalCode?: string }): string {
  return [a.line1, a.street, a.locality, a.city, [a.region, a.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

/** "Open 11 AM to 11 PM, every day" (or without "every day" when the club closes on some days). */
export function hoursLine(s: { hoursText: string; hours: { days: string[] } }): string {
  return `Open ${s.hoursText}${s.hours.days.length === 7 ? ", every day" : ""}`;
}
