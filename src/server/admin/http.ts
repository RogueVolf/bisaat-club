import "server-only";
import type { Db } from "mongodb";
import { clientKey, reply } from "@/server/bookings/http";
import { hitLimit, releaseLimit } from "@/server/bookings/rate-limit";
import { isSameOrigin } from "@/server/http/same-origin";
import { siteUrl } from "@/server/site-url";
import { adminConfigured, checkPasskey, requestHasSession } from "./session";

/** Admin replies are the owner's alone: never stored by a browser or a shared cache. */
export const PRIVATE = { "Cache-Control": "private, no-store" } as const;

export const adminReply = (status: number, body: object, headers: Record<string, string> = {}) =>
  reply(status, body, { ...PRIVATE, ...headers });

/**
 * The checks every admin API makes, in order: admin configured (403), the site's Origin on writes (403), and a
 * valid session (401). Null means go ahead.
 */
export async function adminGate(request: Request, { write }: { write: boolean }): Promise<Response | null> {
  if (!adminConfigured()) return adminReply(403, { reason: "off" });
  if (write && !isSameOrigin(request, (await siteUrl()).origin)) return adminReply(403, { reason: "origin" });
  if (!requestHasSession(request)) return adminReply(401, { reason: "session" });
  return null;
}

const PASSKEY_LIMIT = 5;
const WINDOW_MS = 60_000;

export type PasskeyResult = { ok: true } | { ok: false; reason: "wrong" } | { ok: false; reason: "limited"; retryAfterS: number };

/**
 * One passkey check against the shared limit of 5 failures a minute per IP (sign-in and reverse both count).
 * The attempt is counted before the check, so concurrent guesses are bounded too, and given back when it was
 * right. Over the limit the passkey is not checked at all.
 */
export async function passkeyAttempt(db: Db, request: Request, passkey: string, now: number): Promise<PasskeyResult> {
  const key = `passkey:${clientKey(request)}`;
  const r = await hitLimit(db, key, PASSKEY_LIMIT, WINDOW_MS, now);
  if (!r.ok) return { ok: false, reason: "limited", retryAfterS: r.retryAfterS };
  if (!checkPasskey(passkey)) return { ok: false, reason: "wrong" };
  await releaseLimit(db, key, WINDOW_MS, now);
  return { ok: true };
}
