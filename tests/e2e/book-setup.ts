import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";
import sharp from "sharp";
import { ensureBookingIndexes } from "../../src/server/db/booking-indexes";
import { COLLECTIONS, VALIDATION_OPTIONS, VALIDATORS } from "../../src/server/db/validators";
import { deleteTestBookings } from "./book-data";

export const QR_FILE = path.resolve("public/pay/upi-qr.png");
/**
 * Written when setup put a test QR in place, holding the SHA-256 of the file it wrote, so teardown removes the QR
 * only while it is still that exact file: a real QR the owner put there is never deleted.
 */
export const QR_MARKER = path.resolve(".data/e2e-test-qr");

export const fileHash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

/** Whether the QR in public/pay/ is the test QR a setup wrote (the marker holds its hash). */
export function isOurTestQr(): boolean {
  if (!existsSync(QR_MARKER) || !existsSync(QR_FILE)) return false;
  const recorded = readFileSync(QR_MARKER, "utf8").trim();
  return /^[0-9a-f]{64}$/.test(recorded) && recorded === fileHash(QR_FILE);
}

/** A QR-like test image (not a real payment code): 25 x 25 modules with finder squares, 8 px each. */
async function testQr(): Promise<Buffer> {
  const n = 25;
  const scale = 8;
  const quiet = 4;
  const side = (n + quiet * 2) * scale;
  const px = Buffer.alloc(side * side, 255);
  const dark = (x: number, y: number) => {
    const finder = (fx: number, fy: number) => {
      const dx = x - fx;
      const dy = y - fy;
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return null;
      return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
    };
    const f = finder(0, 0) ?? finder(n - 7, 0) ?? finder(0, n - 7);
    if (f !== null) return f;
    return ((x * 7 + y * 13 + x * y) % 5) < 2;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (dark(x, y))
        for (let dy = 0; dy < scale; dy++)
          px.fill(0, ((y + quiet) * scale + dy) * side + (x + quiet) * scale, ((y + quiet) * scale + dy) * side + (x + quiet + 1) * scale);
  return sharp(px, { raw: { width: side, height: side, channels: 1 } }).png().toBuffer();
}

async function ensureBookingCollections(uri: string, dbName: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
    for (const key of ["bookings", "slotLocks", "rateLimits"] as const) {
      if (!existing.has(COLLECTIONS[key])) {
        await db.createCollection(COLLECTIONS[key], { validator: VALIDATORS[key], ...VALIDATION_OPTIONS });
      }
    }
    await ensureBookingIndexes(db);
  } finally {
    await client.close();
  }
}

export default async function globalSetup() {
  if (existsSync(QR_FILE)) {
    // A QR is already there. Keep the marker only if it is our own test QR left by an interrupted run;
    // otherwise the QR is the owner's, and a stale marker must not let teardown delete it.
    if (existsSync(QR_MARKER) && !isOurTestQr()) rmSync(QR_MARKER, { force: true });
  } else {
    const qr = await testQr();
    mkdirSync(path.dirname(QR_FILE), { recursive: true });
    writeFileSync(QR_FILE, qr);
    mkdirSync(path.dirname(QR_MARKER), { recursive: true });
    writeFileSync(QR_MARKER, createHash("sha256").update(qr).digest("hex"));
  }
  const { MONGODB_URI_BOOKINGS: uri, MONGODB_DB: dbName, DATA_ENCRYPTION_KEY: key } = process.env;
  if (uri && dbName && key) {
    await ensureBookingCollections(uri, dbName);
    await deleteTestBookings(uri, dbName, key);
  }
}
