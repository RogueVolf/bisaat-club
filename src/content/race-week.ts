// No `server-only` import: the page, the structured data and tests share these.

/** Race Week, the weekly sim-racing leaderboard: the facts the /race-week page and its structured data show. */
export const RACE_WEEK = {
  name: "Race Week",
  subheading: "Set the fastest lap of the week on our sim rigs. Top of the leaderboard wins a free hour.",
  when: "Every week, ends Sunday 10 PM",
  prize: "One free hour on a sim rig, valid for two weeks",
  rigPrice: "₹500 per hour on weekdays, ₹650 on weekends",
  // A representative current cycle for the structured data; refreshed weekly alongside the event.
  thisWeekStart: "2026-12-15T11:00:00+05:30",
  thisWeekEnd: "2026-12-20T22:00:00+05:30",
} as const;
