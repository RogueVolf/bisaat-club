import "server-only";
import { unstable_cache } from "next/cache";
import { SEED } from "@/content/seed";
import { z } from "zod";
import { EventSchema, PageSchema, SiteContentSchema, type Page, type SiteContent } from "@/content/schema";
import { PAGE_SLUGS, type PageSlug } from "@/content/pages";
import { assertSafeKeys } from "@/content/safe-keys";
import { getReadDb } from "@/server/db/client";
import { describeFallback } from "./describe-error";
import { COLLECTIONS } from "@/server/db/validators";

function stripId<T extends { _id?: unknown }>(doc: T): Omit<T, "_id"> {
  const { _id, ...rest } = doc;
  void _id;
  return rest;
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;

/** Parse each document on its own; invalid ones are skipped with a warning naming index and issue codes only. */
function parseEach<S extends z.ZodType>(label: string, schema: S, docs: unknown[]): z.output<S>[] {
  const out: z.output<S>[] = [];
  docs.forEach((doc, i) => {
    const r = schema.safeParse(doc);
    if (r.success) out.push(r.data);
    else console.warn(`content: skipping ${label}.${i} (${describeFallback(r.error)})`);
  });
  return out;
}

export function pageFor(content: SiteContent, slug: PageSlug): Page {
  const page = content.pages.find((p) => p.slug === slug) ?? SEED.pages.find((p) => p.slug === slug);
  if (!page) throw new Error(`no page for slug ${slug}`);
  return page;
}

export async function loadSiteContentFromDb(): Promise<SiteContent> {
  const db = await getReadDb();
  const [settings, zones, prices, pages, events] = await Promise.all([
    db.collection(COLLECTIONS.settings).find({ _id: "site" as never }).toArray(),
    db.collection(COLLECTIONS.zones).find({}).toArray(),
    db.collection(COLLECTIONS.prices).find({}).toArray(),
    db.collection(COLLECTIONS.pages).find({}).toArray(),
    db.collection(COLLECTIONS.events).find({}).toArray(),
  ]);
  if (settings.length !== 1) throw new Error("settings document missing");
  if (zones.length === 0 || prices.length === 0) throw new Error("content collections empty");
  const raw = {
    settings: stripId(settings[0]),
    zones: zones.map(stripId),
    prices: prices.map(stripId),
    pages: pages.map(stripId),
    events: events.map(stripId),
  };
  assertSafeKeys(raw);
  // Settings, zones and prices are all-or-nothing: any invalid field fails the whole load.
  const core = SiteContentSchema.parse({ ...raw, pages: [], events: [] }) as SiteContent;
  // Pages and events are per document, so one bad edit cannot take the whole site to the fallback.
  const dbPages = parseEach("pages", PageSchema, raw.pages);
  const seen = new Set<string>();
  const uniquePages = dbPages.filter((p) => (seen.has(p.slug) ? false : (seen.add(p.slug), true)));
  const completed = [...uniquePages, ...SEED.pages.filter((p) => !seen.has(p.slug))];
  const slugOrder = new Map<string, number>(PAGE_SLUGS.map((s, i) => [s, i]));
  completed.sort((a, b) => (slugOrder.get(a.slug) ?? 0) - (slugOrder.get(b.slug) ?? 0));
  const seenEv = new Set<string>();
  const evs = parseEach("events", EventSchema, raw.events).filter((e) => (seenEv.has(e.id) ? false : (seenEv.add(e.id), true)));
  const content = SiteContentSchema.parse({ ...core, pages: completed, events: evs }) as SiteContent;
  return {
    ...content,
    zones: [...content.zones].sort(byOrder),
    prices: [...content.prices].sort(byOrder),
  };
}

type Result = { content: SiteContent; source: "db" | "fallback" };

async function load(): Promise<Result> {
  try {
    return { content: await loadSiteContentFromDb(), source: "db" };
  } catch (e) {
    console.warn(`content: falling back to bundled seed (${describeFallback(e)})`);
    return { content: SEED, source: "fallback" };
  }
}

// "-v2": phase 1 stored a different content shape under "site-content"; a new key keeps a deploy
// from serving those entries for up to a minute.
const cachedLoad: () => Promise<Result> = unstable_cache(load, ["site-content-v2"], {
  revalidate: 60,
  tags: ["content"],
});

/** Cached content, re-checked on read: a cache entry of an older shape is never served. */
export async function getSiteContent(): Promise<Result> {
  const result = await cachedLoad();
  if (!result || !SiteContentSchema.safeParse(result.content).success) {
    console.warn("content: cached content has an unexpected shape, serving bundled seed");
    return { content: SEED, source: "fallback" };
  }
  return result;
}
