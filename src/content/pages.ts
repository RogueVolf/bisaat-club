// No `server-only` import: schema, validators and scripts share this module.

/** Page slugs in the global menu order. */
export const PAGE_SLUGS = [
  "whats-here", "ps5", "sim-racing", "third-space", "prices", "library", "food", "baithak", "race-week", "events", "visit",
] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

export const PAGE_LINKS: { slug: PageSlug; label: string }[] = [
  { slug: "whats-here", label: "What's here" },
  { slug: "ps5", label: "PS5" },
  { slug: "sim-racing", label: "Sim racing" },
  { slug: "third-space", label: "Third space" },
  { slug: "prices", label: "Prices" },
  { slug: "library", label: "Library" },
  { slug: "food", label: "Food" },
  { slug: "baithak", label: "Baithak" },
  { slug: "race-week", label: "Race Week" },
  { slug: "events", label: "Events" },
  { slug: "visit", label: "Visit" },
];

const BRAND = "Bisaat Club";

/** The <title> for an inner page: its own title, naming the brand once. */
export function pageTitle(title: string): string {
  return title.includes(BRAND) ? title : `${title} · ${BRAND}`;
}
