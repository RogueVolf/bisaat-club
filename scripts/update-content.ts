// Brings a live database's site content up to the bundled seed (src/content/seed.ts), for content changes made in
// code: npm run content:update, with MONGODB_URI_WRITE and MONGODB_DB set. Idempotent.
//
// - Updates every collection's validator first (collMod), as the seed does, so new values (the "info" price unit,
//   the "baithak" page) are accepted.
// - Settings: sets the address, map, coordinates, hours and labels from the seed; leaves booking, UPI, the business
//   profile link and everything else as the owner set them.
// - Zones, prices, pages and events: each seed document replaces the one with its id (owner edits to those are
//   overwritten). The separate "ps5-sim" and "xbox-sim" prices are removed: "sim-rig" now holds both rigs.
import { pathToFileURL } from "node:url";
import { MongoClient, type Db } from "mongodb";
import { SEED } from "../src/content/seed";
import { COLLECTIONS, VALIDATION_OPTIONS, VALIDATORS } from "../src/server/db/validators";

const SETTINGS_FIELDS = ["address", "shortAddress", "mapsUrl", "geo", "hours", "hoursText", "openLabel", "openingAt", "paymentMethods"] as const;
const RETIRED_PRICES = ["ps5-sim", "xbox-sim"];

export type UpdateCounts = { zones: number; prices: number; pages: number; events: number; removedPrices: number };

export async function updateContent(db: Db): Promise<UpdateCounts> {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const key of Object.keys(COLLECTIONS) as (keyof typeof COLLECTIONS)[]) {
    const options = { validator: VALIDATORS[key], ...VALIDATION_OPTIONS };
    if (existing.has(COLLECTIONS[key])) await db.command({ collMod: COLLECTIONS[key], ...options });
    else await db.createCollection(COLLECTIONS[key], options);
  }

  const set = Object.fromEntries(SETTINGS_FIELDS.flatMap((f) => (SEED.settings[f] === undefined ? [] : [[f, SEED.settings[f]]])));
  const s = await db.collection(COLLECTIONS.settings).updateOne({ _id: "site" as never }, { $set: set });
  if (s.matchedCount === 0) throw new Error("no settings document: run npm run seed first");

  const upsert = async (name: string, docs: { _id: string }[]) => {
    for (const doc of docs) await db.collection(name).replaceOne({ _id: doc._id as never }, doc, { upsert: true });
    return docs.length;
  };
  const zones = await upsert(COLLECTIONS.zones, SEED.zones.map((z) => ({ _id: z.id, ...z })));
  const prices = await upsert(COLLECTIONS.prices, SEED.prices.map((p) => ({ _id: p.id, ...p })));
  const removed = await db.collection(COLLECTIONS.prices).deleteMany({ _id: { $in: RETIRED_PRICES as never[] } });
  const pages = await upsert(COLLECTIONS.pages, SEED.pages.map((p) => ({ _id: p.slug, ...p })));
  const events = await upsert(COLLECTIONS.events, SEED.events.map((e) => ({ _id: e.id, ...e })));
  return { zones, prices, pages, events, removedPrices: removed.deletedCount };
}

async function main() {
  try {
    process.loadEnvFile(".env");
  } catch {
    // rely on the ambient environment
  }
  const uri = process.env.MONGODB_URI_WRITE;
  const dbName = process.env.MONGODB_DB;
  if (!uri || !dbName) {
    console.error("MONGODB_URI_WRITE and MONGODB_DB must be set");
    process.exit(1);
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const c = await updateContent(client.db(dbName));
    console.log(`content updated: zones ${c.zones}, prices ${c.prices} (removed ${c.removedPrices}), pages ${c.pages}, events ${c.events}`);
  } catch (e) {
    console.error(`content update failed (${e instanceof Error && e.message.startsWith("no settings") ? e.message : e instanceof Error ? e.name : "error"})`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
