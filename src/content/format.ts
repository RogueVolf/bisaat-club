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

/** The station's short name for customers and the owner: the price item's text before its first comma. */
export function stationName(prices: { id: string; item: string }[], id: string): string {
  return prices.find((p) => p.id === id)?.item.split(",")[0].trim() ?? id;
}

/** The address on one line: "5th Floor, Gold Mani Business Centre, Coles Road, Frazer Town, Bengaluru 560005". */
export function fullAddress(a: { line1: string; street: string; locality: string; city: string; postalCode?: string }): string {
  return [a.line1, a.street, a.locality, [a.city, a.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}
