import "server-only";
import { createHmac, hkdfSync, randomBytes, randomInt } from "node:crypto";
import { ConfigError } from "@/server/errors";

/**
 * Keyed hashes for bookings. The keys are derived with HKDF from DATA_ENCRYPTION_KEY (the field encryption
 * key), one per purpose, so no new secret is needed and neither hash can be computed without the key.
 * Note: rotating DATA_ENCRYPTION_KEY changes every hash, so stored upiRefHash values must be recomputed then.
 */

const derived = new Map<string, { source: string; key: Buffer }>();

function hmacKey(info: string): Buffer {
  const source = process.env.DATA_ENCRYPTION_KEY?.trim() ?? "";
  const cached = derived.get(info);
  if (cached && cached.source === source) return cached.key;
  const ikm = /^[A-Za-z0-9+/]+={0,2}$/.test(source) ? Buffer.from(source, "base64") : Buffer.alloc(0);
  if (!source) throw new ConfigError("DATA_ENCRYPTION_KEY is not set");
  if (ikm.length !== 32) throw new ConfigError("DATA_ENCRYPTION_KEY must be 32 random bytes, base64-encoded");
  const key = Buffer.from(hkdfSync("sha256", ikm, Buffer.alloc(0), info, 32));
  derived.set(info, { source, key });
  return key;
}

const hmac = (info: string, value: string) => createHmac("sha256", hmacKey(info)).update(value, "utf8").digest("hex");

/** Unique-index value for a UPI transaction ID. */
export function upiRefHash(ref: string): string {
  return hmac("bookings.upiRef.v1", ref);
}

/**
 * Proof that a browser made the hold for a booking, kept in an HttpOnly cookie: the screenshot and confirm
 * routes need it, because booking ids (ObjectIds) are partly predictable and must not work on their own.
 */
export function holdProof(bookingId: string): string {
  return hmac("bookings.hold.v1", bookingId);
}

/** Rate-limit and hold-count key for a client IP: the raw IP is never stored. */
export function ipKey(ip: string): string {
  return hmac("rateLimits.ip.v1", ip);
}

const REF_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Public booking reference, for example BC-7K2Q. Not secret; the unique index catches the rare repeat. */
export function newRef(): string {
  let s = "BC-";
  for (let i = 0; i < 4; i++) s += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return s;
}

/** Unguessable confirmation-page token: 128 random bits, base64url. */
export function newToken(): string {
  return randomBytes(16).toString("base64url");
}
