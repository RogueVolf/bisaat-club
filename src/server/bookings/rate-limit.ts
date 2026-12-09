import "server-only";
import type { Db } from "mongodb";
import { COLLECTIONS } from "@/server/db/validators";

type Window = { _id: string; count: number; expiresAt: Date };

const isDuplicate = (e: unknown) => (e as { code?: number })?.code === 11000;

/**
 * Fixed-window limiter shared across serverless instances. One document per key and window, `_id`
 * `<key>:<windowStart>`, removed by the TTL index on `expiresAt` (the window end). `key` must already be
 * hashed (see ipKey): raw IPs are never stored.
 */
export async function hitLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): Promise<{ ok: boolean; retryAfterS: number }> {
  const start = Math.floor(now / windowMs) * windowMs;
  const end = start + windowMs;
  const col = db.collection<Window>(COLLECTIONS.rateLimits);
  const update = () =>
    col.findOneAndUpdate(
      { _id: `${key}:${start}` },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(end) } },
      { upsert: true, returnDocument: "after" },
    );
  let doc: Window | null;
  try {
    doc = await update();
  } catch (e) {
    // Two first hits raced on the upsert; the second retry finds the document.
    if (!isDuplicate(e)) throw e;
    doc = await update();
  }
  const count = doc?.count ?? 1;
  return count <= limit ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: Math.max(1, Math.ceil((end - now) / 1000)) };
}

/**
 * Gives back one hit counted by hitLimit with the same key, window and `now`. For limits on failures only: count
 * the attempt first (so concurrent attempts are bounded too), then release it when it succeeded.
 */
export async function releaseLimit(db: Db, key: string, windowMs: number, now: number = Date.now()): Promise<void> {
  const start = Math.floor(now / windowMs) * windowMs;
  await db.collection<Window>(COLLECTIONS.rateLimits).updateOne({ _id: `${key}:${start}`, count: { $gt: 0 } }, { $inc: { count: -1 } });
}
