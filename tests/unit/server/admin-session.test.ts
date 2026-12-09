import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "bc_admin" && jar.value !== undefined ? { name, value: jar.value } : undefined) }),
}));

import {
  adminConfigured, checkPasskey, clearSessionCookie, issueSession, requestHasSession, requireAdmin, SESSION_COOKIE,
  SESSION_MS, sessionCookie, verifySession,
} from "@/server/admin/session";

const PASSKEY = "correct-horse-battery-staple";
const SECRET = "a-session-secret-of-some-length";
const NOW = Date.parse("2026-12-13T10:00:00+05:30");

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSKEY", PASSKEY);
  vi.stubEnv("ADMIN_SESSION_SECRET", SECRET);
  vi.stubEnv("VERCEL", "");
  jar.value = undefined;
});
afterEach(() => vi.unstubAllEnvs());

describe("checkPasskey", () => {
  it("accepts the passkey and rejects anything else", () => {
    expect(checkPasskey(PASSKEY)).toBe(true);
    expect(checkPasskey(`${PASSKEY} `)).toBe(false);
    expect(checkPasskey(PASSKEY.toUpperCase())).toBe(false);
  });

  it("is false for a wrong-length passkey, without throwing", () => {
    expect(() => checkPasskey("x")).not.toThrow();
    expect(checkPasskey("x")).toBe(false);
    expect(checkPasskey("")).toBe(false);
    expect(checkPasskey(PASSKEY.repeat(20))).toBe(false);
  });

  it("is false when admin is not configured, even for an empty input", () => {
    vi.stubEnv("ADMIN_PASSKEY", "");
    expect(checkPasskey("")).toBe(false);
  });
});

describe("adminConfigured", () => {
  it("needs a passkey of at least 8 characters and a secret of at least 16", () => {
    expect(adminConfigured()).toBe(true);
    vi.stubEnv("ADMIN_PASSKEY", "Ab3$xyz");
    expect(adminConfigured()).toBe(false);
    vi.stubEnv("ADMIN_PASSKEY", "Ab3$xyz9");
    expect(adminConfigured()).toBe(true);
    vi.stubEnv("ADMIN_PASSKEY", PASSKEY);
    vi.stubEnv("ADMIN_SESSION_SECRET", "");
    expect(adminConfigured()).toBe(false);
    vi.stubEnv("ADMIN_SESSION_SECRET", "short");
    expect(adminConfigured()).toBe(false);
  });
});

describe("sessions", () => {
  it("a fresh session verifies until it expires 12 hours later", () => {
    const s = issueSession(NOW);
    expect(s).toMatch(/^v1\.\d+\.[A-Za-z0-9_-]+$/);
    expect(verifySession(s, NOW)).toBe(true);
    expect(verifySession(s, NOW + SESSION_MS - 1)).toBe(true);
  });

  it("an expired cookie fails", () => {
    const s = issueSession(NOW);
    expect(verifySession(s, NOW + SESSION_MS)).toBe(false);
    expect(verifySession(s, NOW + SESSION_MS + 60_000)).toBe(false);
  });

  it("a tampered HMAC fails", () => {
    const s = issueSession(NOW);
    const mac = s.split(".")[2];
    const flipped = `${mac.slice(0, -1)}${mac.endsWith("A") ? "B" : "A"}`;
    expect(verifySession(`v1.${s.split(".")[1]}.${flipped}`, NOW)).toBe(false);
    expect(verifySession(`${s}x`, NOW)).toBe(false);
    expect(verifySession(s.slice(0, -2), NOW)).toBe(false);
  });

  it("a tampered expiry fails", () => {
    const [, exp, mac] = issueSession(NOW).split(".");
    expect(verifySession(`v1.${Number(exp) + 3_600_000}.${mac}`, NOW)).toBe(false);
  });

  it("a cookie made with another secret fails", () => {
    const s = issueSession(NOW);
    vi.stubEnv("ADMIN_SESSION_SECRET", "another-session-secret-entirely");
    expect(verifySession(s, NOW)).toBe(false);
  });

  it("garbage and missing cookies fail without throwing", () => {
    for (const v of [undefined, "", "v1", "v1..", "v2.1.abc", "v1.notanumber.abc", "v1.1e20.abc", "💥"]) {
      expect(verifySession(v, NOW)).toBe(false);
    }
  });

  it("nothing verifies when admin is not configured", () => {
    const s = issueSession(NOW);
    vi.stubEnv("ADMIN_PASSKEY", "");
    expect(verifySession(s, NOW)).toBe(false);
    expect(() => issueSession(NOW)).toThrow();
  });
});

describe("requireAdmin", () => {
  it("reads the bc_admin cookie", async () => {
    expect(await requireAdmin()).toBe(false);
    jar.value = issueSession(Date.now());
    expect(await requireAdmin()).toBe(true);
    jar.value = "v1.1.forged";
    expect(await requireAdmin()).toBe(false);
  });
});

describe("cookies on responses", () => {
  const req = (url = "http://localhost:3000/api/admin/login", headers: Record<string, string> = {}) => new Request(url, { method: "POST", headers });

  it("the session cookie is HttpOnly, SameSite=Lax (so the owner email's link works), Path=/, 12 hours", () => {
    const c = sessionCookie(req(), "v1.1.x");
    expect(c).toMatch(new RegExp(`^${SESSION_COOKIE}=v1\\.1\\.x;`));
    expect(c).toContain("Path=/;");
    expect(c).toContain(`Max-Age=${SESSION_MS / 1000}`);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).not.toContain("Strict");
    expect(c).not.toContain("Secure");
  });

  it("is Secure over HTTPS, behind a TLS proxy, and always on Vercel", () => {
    expect(sessionCookie(req("https://bisaat.club/api/admin/login"), "v")).toContain("Secure");
    expect(sessionCookie(req(undefined, { "x-forwarded-proto": "https" }), "v")).toContain("Secure");
    vi.stubEnv("VERCEL", "1");
    expect(sessionCookie(req(), "v")).toContain("Secure");
  });

  it("clearing expires it", () => {
    const c = clearSessionCookie(req());
    expect(c).toMatch(/^bc_admin=;/);
    expect(c).toContain("Max-Age=0");
  });

  it("requestHasSession reads the Cookie header", () => {
    const s = issueSession(NOW);
    expect(requestHasSession(req(undefined, { cookie: `a=1; bc_admin=${s}; b=2` }), NOW)).toBe(true);
    expect(requestHasSession(req(undefined, { cookie: `xbc_admin=${s}` }), NOW)).toBe(false);
    expect(requestHasSession(req(), NOW)).toBe(false);
  });
});
