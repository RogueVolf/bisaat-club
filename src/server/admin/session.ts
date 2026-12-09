import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ConfigError } from "@/server/errors";

/**
 * The owner's sign-in. One passkey (ADMIN_PASSKEY, at least 8 characters; sign-in is rate-limited to 5 tries a
 * minute) compared in constant time, and a
 * 12-hour session cookie `bc_admin` = `v1.<expiresMs>.<hmac>`, HMAC-SHA256 with ADMIN_SESSION_SECRET over
 * `v1.<expiresMs>`. Changing the secret signs everyone out. Nothing about the session is stored server-side.
 * SameSite=Lax, so the "Open admin" link in the owner's email arrives signed in; every admin write is a POST that
 * also checks the exact Origin, so Lax adds no cross-site write path.
 */

export const SESSION_COOKIE = "bc_admin";
export const SESSION_MS = 12 * 60 * 60 * 1000;
export const MIN_PASSKEY_LENGTH = 8;
export const MIN_SECRET_LENGTH = 16;

const passkey = () => process.env.ADMIN_PASSKEY?.trim() ?? "";
const secret = () => process.env.ADMIN_SESSION_SECRET?.trim() ?? "";

/** Both secrets set and long enough. The proxy applies the same test before /admin is served at all. */
export function adminConfigured(): boolean {
  return passkey().length >= MIN_PASSKEY_LENGTH && secret().length >= MIN_SECRET_LENGTH;
}

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Constant time whatever the input's length: both sides are hashed to 32 bytes first. */
export function checkPasskey(input: string): boolean {
  if (!adminConfigured() || typeof input !== "string") return false;
  return timingSafeEqual(digest(input), digest(passkey()));
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload, "utf8").digest("base64url");

export function issueSession(now: number): string {
  if (!adminConfigured()) throw new ConfigError("Admin is not configured");
  const payload = `v1.${now + SESSION_MS}`;
  return `${payload}.${sign(payload)}`;
}

const SESSION = /^v1\.(\d{13,15})\.([A-Za-z0-9_-]{43})$/;

export function verifySession(cookie: string | undefined, now: number): boolean {
  if (!cookie || !adminConfigured()) return false;
  const m = SESSION.exec(cookie);
  if (!m) return false;
  const expires = Number(m[1]);
  // Never longer than a fresh session: guards against a session issued with a clock far ahead
  if (!(expires > now && expires <= now + SESSION_MS)) return false;
  const expected = Buffer.from(sign(`v1.${m[1]}`));
  const given = Buffer.from(m[2]);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** For pages: whether this request carries a valid session. */
export async function requireAdmin(): Promise<boolean> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value, Date.now());
}

/** For route handlers, read straight from the request. */
export function requestHasSession(request: Request, now: number = Date.now()): boolean {
  const prefix = `${SESSION_COOKIE}=`;
  const value = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(prefix))
    ?.slice(prefix.length);
  return verifySession(value, now);
}

function secureCookie(request: Request): boolean {
  if (process.env.VERCEL) return true;
  if (new URL(request.url).protocol === "https:") return true;
  const proto = request.headers.get("x-forwarded-proto") ?? "";
  return proto.split(",").some((p) => p.trim().toLowerCase() === "https");
}

function cookieAttrs(request: Request, maxAgeS: number): string[] {
  return ["Path=/", `Max-Age=${maxAgeS}`, "HttpOnly", "SameSite=Lax", ...(secureCookie(request) ? ["Secure"] : [])];
}

/** Set-Cookie for a new session. Secure whenever the request came over HTTPS, and always on Vercel. */
export function sessionCookie(request: Request, value: string): string {
  return [`${SESSION_COOKIE}=${value}`, ...cookieAttrs(request, SESSION_MS / 1000)].join("; ");
}

export function clearSessionCookie(request: Request): string {
  return [`${SESSION_COOKIE}=`, ...cookieAttrs(request, 0)].join("; ");
}
