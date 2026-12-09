import { createHmac, hkdfSync } from "node:crypto";
import { rmSync } from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";
import { COLLECTIONS } from "../../src/server/db/validators";

/**
 * Test data for the booking e2e suite. Every booking test sends its requests from an address in TEST-NET-2
 * (198.51.100.0/24, reserved for documentation, so never a real visitor), which keeps rate limits and the
 * live-hold count per test and lets setup and teardown find and delete exactly the bookings the tests made.
 */
export const TEST_NET = "198.51.100.";
export const testIps = () => Array.from({ length: 256 }, (_, i) => `${TEST_NET}${i}`);

/** The route's ipKey (src/server/bookings/crypto.ts), which cannot be imported here (server-only). */
function ipKey(ip: string, keyB64: string): string {
  const key = Buffer.from(hkdfSync("sha256", Buffer.from(keyB64, "base64"), Buffer.alloc(0), "rateLimits.ip.v1", 32));
  return createHmac("sha256", key).update(ip, "utf8").digest("hex");
}

/** Deletes the bookings, slot locks and rate-limit windows made from the test addresses. */
export async function deleteTestBookings(uri: string, dbName: string, keyB64: string): Promise<number> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const keys = testIps().map((ip) => ipKey(ip, keyB64));
    const bookings = db.collection<{ _id: string; ipKey?: string }>(COLLECTIONS.bookings);
    const ids = (await bookings.find({ ipKey: { $in: keys } }, { projection: { _id: 1 } }).toArray()).map((b) => b._id);
    await db.collection<{ bookingId: string }>(COLLECTIONS.slotLocks).deleteMany({ bookingId: { $in: ids } });
    await bookings.deleteMany({ _id: { $in: ids } });
    // The local screenshot stand-in (src/server/bookings/screenshots.ts)
    for (const id of ids) rmSync(path.resolve(".data/screenshots", `${id}.webp`), { force: true });
    const keyAlt = keys.join("|");
    await db.collection<{ _id: string }>(COLLECTIONS.rateLimits).deleteMany({ _id: { $regex: `^[a-z]+:(?:${keyAlt}):` } });
    return ids.length;
  } finally {
    await client.close();
  }
}
