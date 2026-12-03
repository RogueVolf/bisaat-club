import type { SiteEvent } from "./schema";

/** Published events that have not ended yet (a running event still counts), soonest first. */
export function upcomingEvents(events: SiteEvent[], now: number): SiteEvent[] {
  return events
    .filter((e) => e.published && Date.parse(e.endsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
