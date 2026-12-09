import "server-only";
import type { Db } from "mongodb";
import { clientIp } from "@/server/http/client-ip";
import { isSameOrigin } from "@/server/http/same-origin";
import { siteUrl } from "@/server/site-url";
import { timingSafeEqual } from "node:crypto";
import { holdProof, ipKey } from "./crypto";
import { hitLimit } from "./rate-limit";

/**
 * Shared pieces of the public booking routes. Bodies carry a `reason` code for the page to word; they never
 * carry customer data, OCR text or error details.
 */

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function reply(status: number, body: object, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export const OBJECT_ID = /^[0-9a-f]{24}$/;

/** 403 unless the request's Origin is the site's. */
export async function checkOrigin(request: Request): Promise<Response | null> {
  return isSameOrigin(request, (await siteUrl()).origin) ? null : reply(403, { reason: "origin" });
}

/** The hashed client IP: used for rate limits and the live-hold count, never stored raw. */
export function clientKey(request: Request): string {
  return ipKey(clientIp(request.headers));
}

/** 429 once this IP has made more than `limit` requests of this kind in the last minute. */
export async function limit(db: Db, kind: string, key: string, perMinute: number): Promise<Response | null> {
  const r = await hitLimit(db, `${kind}:${key}`, perMinute, 60_000);
  return r.ok ? null : reply(429, { reason: "rate-limit" }, { "Retry-After": String(r.retryAfterS) });
}

/** Parses a JSON body, or null when it is not JSON. */
export async function jsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const holdCookieName = (id: string) => `bc_hold_${id}`;
const HOLD_COOKIE_MAX_AGE_S = 24 * 60 * 60;

function overHttps(request: Request): boolean {
  if (new URL(request.url).protocol === "https:") return true;
  const proto = request.headers.get("x-forwarded-proto") ?? "";
  return proto.split(",").some((p) => p.trim().toLowerCase() === "https");
}

/** Set-Cookie value proving this browser made the hold. Scoped to the booking routes; JavaScript cannot read it. */
export function holdCookie(request: Request, id: string): string {
  return [
    `${holdCookieName(id)}=${holdProof(id)}`,
    "Path=/api/book",
    `Max-Age=${HOLD_COOKIE_MAX_AGE_S}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(overHttps(request) ? ["Secure"] : []),
  ].join("; ");
}

/** 404 (as if there were no such booking) unless the request carries this booking's hold cookie. */
export function checkHoldProof(request: Request, id: string): Response | null {
  const name = holdCookieName(id);
  const given = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
  const expected = Buffer.from(holdProof(id));
  const ok = given !== undefined && given.length === expected.length && timingSafeEqual(Buffer.from(given), expected);
  return ok ? null : reply(404, { reason: "not-found" });
}
