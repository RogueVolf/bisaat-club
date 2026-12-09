// No `server-only` import: scripts/seed.ts and the e2e setup use this module.
import type { Db } from "mongodb";
import { COLLECTIONS } from "./validators";

/** The bookings and rate-limit indexes. Idempotent. */
export async function ensureBookingIndexes(db: Db) {
  const bookings = db.collection(COLLECTIONS.bookings);
  await bookings.createIndex({ ref: 1 }, { unique: true });
  await bookings.createIndex({ token: 1 }, { unique: true });
  await bookings.createIndex({ upiRefHash: 1 }, { unique: true, partialFilterExpression: { upiRefHash: { $exists: true } } });
  await bookings.createIndex({ date: 1, station: 1 });
  await bookings.createIndex({ status: 1, holdExpiresAt: 1 });
  await db.collection(COLLECTIONS.rateLimits).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
