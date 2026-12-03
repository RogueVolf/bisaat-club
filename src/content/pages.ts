// No `server-only` import: schema, validators and scripts share this module.

/** Page slugs in the global menu order. */
export const PAGE_SLUGS = [
  "whats-here", "sim-racing", "third-space", "prices", "library", "events", "visit",
] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

export const PAGE_LINKS: { slug: PageSlug; label: string }[] = [
  { slug: "whats-here", label: "What's here" },
  { slug: "sim-racing", label: "Sim racing" },
  { slug: "third-space", label: "Third space" },
  { slug: "prices", label: "Prices" },
  { slug: "library", label: "Library" },
  { slug: "events", label: "Events" },
  { slug: "visit", label: "Visit" },
];
