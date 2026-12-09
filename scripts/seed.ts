import { pathToFileURL } from "node:url";
import { MongoClient, type Db } from "mongodb";
import { SEED } from "../src/content/seed";
import { COLLECTIONS, VALIDATION_OPTIONS, VALIDATORS } from "../src/server/db/validators";

const WA_URL = "https://wa.me/919945205694";
const WA_LABEL = "Book on WhatsApp";

/** Collections that start empty: created with their validator, never filled by the seed. */
type EmptyCollection = "bookings" | "slotLocks" | "rateLimits";

export type SeedCounts = { settings: number; zones: number; prices: number; pages: number; events: number };

/**
 * Settings fields added after the first launch. Each is set from the seed only where the live document lacks
 * it, so owner edits are never overwritten. Without this, a document missing a now-required field fails the
 * app's schema and the whole site silently serves the bundled content instead.
 */
const SETTINGS_BACKFILL: Record<string, unknown> = {
  openLabel: SEED.settings.openLabel,
  "address.postalCode": SEED.settings.address.postalCode,
  "address.landmark": SEED.settings.address.landmark,
  paymentMethods: SEED.settings.paymentMethods,
  houseRules: SEED.settings.houseRules,
  booking: SEED.settings.booking,
};

/** Zone poses as shipped in phase 1. A zone still holding exactly these gets the current seed pose. */
export const PHASE1_POSES: Record<string, { cam: [number, number]; yaw: number; pitch: number; at: [number, number, number] | null }> = {
  door: { cam: [3.45, 4.95], yaw: 30, pitch: -5, at: null },
  ps5: { cam: [4.1, 2.55], yaw: -90, pitch: -12, at: [1.5, 1.0, 2.5] },
  race: { cam: [4.35, 4.5], yaw: 0, pitch: -8, at: [4.3, 1.3, 1.2] },
  games: { cam: [4.5, 4.3], yaw: 62, pitch: -12, at: [6.9, 1.0, 2.9] },
  lib: { cam: [7.7, 3.7], yaw: 52, pitch: -7, at: [9.8, 1.2, 2.7] },
  desk: { cam: [5.9, 2.1], yaw: 179, pitch: 0, at: [5.95, 1.3, 4.7] },
};

async function backfillZones(db: Db) {
  const zones = db.collection(COLLECTIONS.zones);
  for (const z of SEED.zones) {
    if (z.pageSlug) {
      await zones.updateOne({ _id: z.id as never, pageSlug: { $exists: false } }, { $set: { pageSlug: z.pageSlug } });
    }
  }
}

/** Only a zone whose whole pose still equals the phase 1 value is moved; any owner edit keeps all four fields. */
async function migrateZonePoses(db: Db) {
  const zones = db.collection(COLLECTIONS.zones);
  for (const z of SEED.zones) {
    const p1 = PHASE1_POSES[z.id];
    if (!p1) continue;
    await zones.updateOne(
      { _id: z.id as never, cam: p1.cam, yaw: p1.yaw, pitch: p1.pitch, at: p1.at },
      { $set: { cam: z.cam, yaw: z.yaw, pitch: z.pitch, at: z.at } },
    );
  }
}

async function backfillSettings(db: Db) {
  // One pipeline update fills every missing field together: the current validator requires them all, so
  // setting them one at a time would be rejected while the document is still incomplete.
  const fill = Object.fromEntries(
    Object.entries(SETTINGS_BACKFILL).map(([field, value]) => [field, { $ifNull: ["$" + field, { $literal: value }] }]),
  );
  await db.collection(COLLECTIONS.settings).updateOne({ _id: "site" as never }, [
    { $set: fill },
    // Only a button still holding both old WhatsApp values moves to /book; any owner edit keeps both.
    {
      $set: {
        bookingUrl: {
          $cond: [
            { $and: [{ $eq: ["$bookingUrl", WA_URL] }, { $eq: ["$bookingLabel", WA_LABEL] }] },
            SEED.settings.bookingUrl, "$bookingUrl",
          ],
        },
        bookingLabel: {
          $cond: [
            { $and: [{ $eq: ["$bookingUrl", WA_URL] }, { $eq: ["$bookingLabel", WA_LABEL] }] },
            SEED.settings.bookingLabel, "$bookingLabel",
          ],
        },
      },
    },
  ]);
}

async function ensureBookingIndexes(db: Db) {
  const bookings = db.collection(COLLECTIONS.bookings);
  await bookings.createIndex({ ref: 1 }, { unique: true });
  await bookings.createIndex({ token: 1 }, { unique: true });
  await bookings.createIndex({ upiRefHash: 1 }, { unique: true, partialFilterExpression: { upiRefHash: { $exists: true } } });
  await bookings.createIndex({ date: 1, station: 1 });
  await bookings.createIndex({ status: 1, holdExpiresAt: 1 });
  await db.collection(COLLECTIONS.rateLimits).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}

export async function seedDatabase(db: Db, opts: { ifEmpty: boolean }): Promise<SeedCounts> {
  const docs: Record<Exclude<keyof typeof COLLECTIONS, EmptyCollection>, { _id: string }[]> = {
    settings: [{ _id: "site", ...SEED.settings }],
    zones: SEED.zones.map((z) => ({ _id: z.id, ...z })),
    prices: SEED.prices.map((p) => ({ _id: p.id, ...p })),
    pages: SEED.pages.map((p) => ({ _id: p.slug, ...p })),
    events: SEED.events.map((e) => ({ _id: e.id, ...e })),
  };
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));

  for (const key of Object.keys(COLLECTIONS) as (keyof typeof COLLECTIONS)[]) {
    const name = COLLECTIONS[key];
    const options = { validator: VALIDATORS[key], ...VALIDATION_OPTIONS };
    if (existing.has(name)) {
      // Always bring the validator up to date, even with --if-empty. collMod does not re-check existing
      // documents, so this is safe on live data; the backfill below then completes them.
      await db.command({ collMod: name, ...options });
      if (opts.ifEmpty && (await db.collection(name).countDocuments({}, { limit: 1 })) > 0) continue;
    } else {
      await db.createCollection(name, options);
    }
    if (!(key in docs)) continue;
    for (const doc of docs[key as keyof typeof docs]) {
      await db.collection(name).replaceOne({ _id: doc._id as never }, doc, { upsert: true });
    }
  }

  await backfillSettings(db);
  await ensureBookingIndexes(db);
  await backfillZones(db);
  await migrateZonePoses(db);

  return {
    settings: await db.collection(COLLECTIONS.settings).countDocuments(),
    zones: await db.collection(COLLECTIONS.zones).countDocuments(),
    prices: await db.collection(COLLECTIONS.prices).countDocuments(),
    pages: await db.collection(COLLECTIONS.pages).countDocuments(),
    events: await db.collection(COLLECTIONS.events).countDocuments(),
  };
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
    const c = await seedDatabase(client.db(dbName), { ifEmpty: process.argv.includes("--if-empty") });
    console.log(`settings ${c.settings}, zones ${c.zones}, prices ${c.prices}, pages ${c.pages}, events ${c.events}`);
  } catch (e) {
    console.error(`seed failed (${e instanceof Error ? e.name : "error"})`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
