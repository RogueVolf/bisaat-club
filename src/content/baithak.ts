// No `server-only` import: the page, the structured data and tests share these.

/** Bisaat Baithak, the weekly game night: the facts the /baithak page and its structured data show. */
export const BAITHAK = {
  name: "Bisaat Baithak",
  subheading: "Come alone or bring friends. We'll find you a table and teach you the game.",
  when: "Every Thursday, 7 PM to 10 PM",
  firstNight: "Thursday 17 December 2026",
  firstStart: "2026-12-17T19:00:00+05:30",
  firstEnd: "2026-12-17T22:00:00+05:30",
  price: "₹250 per person, including board games all evening and a canned drink of your choice",
  priceInr: 250,
  seats: 20,
} as const;
