import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEED } from "@/content/seed";

const m = vi.hoisted(() => ({
  hitLimit: vi.fn<(...args: unknown[]) => Promise<{ ok: boolean; retryAfterS: number }>>(async () => ({ ok: true, retryAfterS: 0 })),
  releaseLimit: vi.fn(async () => {}),
  adminAddBooking: vi.fn(),
  reverseBooking: vi.fn(),
  getById: vi.fn(),
  getScreenshot: vi.fn(),
  sendBookingEmails: vi.fn(async () => {}),
  after: vi.fn(),
  dbDown: false,
}));

vi.mock("@/server/db/client", () => ({
  getBookingsDb: async () => {
    if (m.dbDown) throw new Error("down");
    return {};
  },
  bookingsConfigured: () => true,
}));
vi.mock("@/server/site-url", () => ({ siteUrl: async () => new URL("https://bisaat.club") }));
vi.mock("@/server/content/repository", () => ({ getSiteContent: async () => ({ content: SEED, source: "fallback" }) }));
vi.mock("@/server/bookings/rate-limit", () => ({ hitLimit: m.hitLimit, releaseLimit: m.releaseLimit }));
vi.mock("@/server/bookings/repository", () => ({
  adminAddBooking: m.adminAddBooking, reverseBooking: m.reverseBooking, getById: m.getById,
}));
vi.mock("@/server/bookings/screenshots", () => ({ getScreenshot: m.getScreenshot }));
vi.mock("@/server/bookings/tick", () => ({ sendBookingEmails: m.sendBookingEmails }));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { POST as login } from "@/app/api/admin/login/route";
import { POST as logout } from "@/app/api/admin/logout/route";
import { POST as add } from "@/app/api/admin/bookings/route";
import { POST as reverse } from "@/app/api/admin/bookings/[id]/reverse/route";
import { GET as screenshot } from "@/app/api/admin/screenshots/[id]/route";
import { issueSession } from "@/server/admin/session";

const ORIGIN = "https://bisaat.club";
const PASSKEY = "correct-horse-battery-staple";
const ID = "65a1b2c3d4e5f60718293a4b";
const NOW = Date.parse("2026-12-15T10:30:00+05:30");
const params = (id = ID) => ({ params: Promise.resolve({ id }) });

const session = () => `bc_admin=${issueSession(Date.now())}`;
const json = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie: session(), ...headers },
    body: JSON.stringify(body),
  });
const form = (passkey: string, headers: Record<string, string> = { origin: ORIGIN }) =>
  new Request(`${ORIGIN}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams({ passkey }).toString(),
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubEnv("ADMIN_PASSKEY", PASSKEY);
  vi.stubEnv("ADMIN_SESSION_SECRET", "a-session-secret-of-some-length");
  vi.stubEnv("DATA_ENCRYPTION_KEY", Buffer.alloc(32, 3).toString("base64"));
  vi.stubEnv("VERCEL", "");
  m.dbDown = false;
  for (const f of Object.values(m)) if (vi.isMockFunction(f)) f.mockClear();
  m.hitLimit.mockResolvedValue({ ok: true, retryAfterS: 0 });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/admin/login", () => {
  it("a correct passkey sets the session cookie and goes to /admin (303), releasing the attempt", async () => {
    const res = await login(form(PASSKEY));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin");
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^bc_admin=v1\.\d+\.[A-Za-z0-9_-]{43}; Path=\/; Max-Age=43200; HttpOnly; SameSite=Strict; Secure$/);
    expect(m.hitLimit).toHaveBeenCalledTimes(1);
    expect(m.hitLimit.mock.calls[0].slice(1, 4)).toEqual([expect.stringMatching(/^passkey:[0-9a-f]{64}$/), 5, 60_000]);
    expect(m.releaseLimit).toHaveBeenCalledTimes(1);
  });

  it("takes JSON too", async () => {
    const res = await login(json("/api/admin/login", { passkey: PASSKEY }, { cookie: "" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie")).toContain("bc_admin=v1.");
  });

  it("a wrong passkey goes back to the sign-in page with e=1 and counts", async () => {
    const res = await login(form("not-the-passkey"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/login?e=1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(m.releaseLimit).not.toHaveBeenCalled();
  });

  it("over the limit it answers 429 without checking the passkey, even a correct one", async () => {
    m.hitLimit.mockResolvedValue({ ok: false, retryAfterS: 40 });
    const res = await login(form(PASSKEY));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("40");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.text()).toContain("Too many");
  });

  it("refuses another origin and an unconfigured admin", async () => {
    expect((await login(form(PASSKEY, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await login(form(PASSKEY, {}))).status).toBe(403);
    vi.stubEnv("ADMIN_SESSION_SECRET", "");
    expect((await login(form(PASSKEY))).status).toBe(403);
    expect(m.hitLimit).not.toHaveBeenCalled();
  });

  it("with the database down it says sign-in is unavailable (e=2), never signs in", async () => {
    m.dbDown = true;
    const res = await login(form(PASSKEY));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/login?e=2");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("a missing or oversized passkey is a plain failure", async () => {
    expect((await login(json("/api/admin/login", {}, { cookie: "" }))).headers.get("location")).toBe("/admin/login?e=1");
    expect((await login(form("x".repeat(600)))).headers.get("location")).toBe("/admin/login?e=1");
  });
});

describe("POST /api/admin/logout", () => {
  it("clears the cookie and goes to the sign-in page", async () => {
    const res = await logout(json("/api/admin/logout", {}));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/login");
    expect(res.headers.get("set-cookie")).toMatch(/^bc_admin=; Path=\/; Max-Age=0;/);
  });

  it("refuses another origin", async () => {
    expect((await logout(json("/api/admin/logout", {}, { origin: "https://evil.example" }))).status).toBe(403);
  });
});

const ADD = { station: "ps5-sim", date: "2026-12-19", start: 16, hours: 2, name: "Blocked: maintenance" };

describe("POST /api/admin/bookings", () => {
  beforeEach(() => m.adminAddBooking.mockResolvedValue({ ok: true, id: ID }));

  it("needs a session, then the origin", async () => {
    expect((await add(json("/api/admin/bookings", ADD, { cookie: "" }))).status).toBe(401);
    expect((await add(json("/api/admin/bookings", ADD, { cookie: "bc_admin=v1.1.forged" }))).status).toBe(401);
    expect((await add(json("/api/admin/bookings", ADD, { origin: "https://evil.example" }))).status).toBe(403);
    expect(m.adminAddBooking).not.toHaveBeenCalled();
  });

  it("adds a confirmed booking for the hours, with no email when there is no address", async () => {
    const res = await add(json("/api/admin/bookings", { ...ADD, note: " paid cash ", amount: 700 }));
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(m.adminAddBooking).toHaveBeenCalledWith(
      {},
      { station: "ps5-sim", date: "2026-12-19", hours: [16, 17], name: "Blocked: maintenance", note: "paid cash", amount: 700 },
      NOW,
    );
    expect(m.after).not.toHaveBeenCalled();
  });

  it("emails the customer after the response when an address is given", async () => {
    const res = await add(json("/api/admin/bookings", { ...ADD, name: "Ayesha", phone: "99452 05694", email: "ayesha@example.com" }));
    expect(res.status).toBe(201);
    expect(m.adminAddBooking.mock.calls[0][1]).toMatchObject({ phone: "+919945205694", email: "ayesha@example.com" });
    expect(m.after).toHaveBeenCalledTimes(1);
    await (m.after.mock.calls[0] as unknown as [() => Promise<void>])[0]();
    expect(m.sendBookingEmails).toHaveBeenCalledWith(ID);
  });

  it("409 with the hours when they are taken", async () => {
    m.adminAddBooking.mockResolvedValue({ ok: false, reason: "taken", hours: [17] });
    const res = await add(json("/api/admin/bookings", ADD));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ reason: "taken", hours: [17] });
  });

  it.each([
    ["unknown station", { station: "pool" }],
    ["bad date", { date: "2026-02-30" }],
    ["a past day", { date: "2026-12-14" }],
    ["too far ahead", { date: "2027-06-01" }],
    ["before opening", { start: 9 }],
    ["past closing", { start: 22, hours: 2 }],
    ["empty name", { name: "  " }],
    ["bad phone", { phone: "12" }],
    ["bad email", { email: "not-an-email" }],
    ["negative amount", { amount: -1 }],
    ["extra field", { status: "held" }],
  ])("400 for %s", async (_, patch) => {
    const res = await add(json("/api/admin/bookings", { ...ADD, ...patch }));
    expect(res.status).toBe(400);
    expect(m.adminAddBooking).not.toHaveBeenCalled();
  });

  it("allows the current hour today (a walk-in), not an hour already gone", async () => {
    const res = await add(json("/api/admin/bookings", { ...ADD, date: "2026-12-15", start: 10, hours: 1 }));
    // 10 AM is before opening at 11, so it is refused; 11 AM onwards is fine
    expect(res.status).toBe(400);
    vi.setSystemTime(Date.parse("2026-12-15T14:40:00+05:30"));
    expect((await add(json("/api/admin/bookings", { ...ADD, date: "2026-12-15", start: 13, hours: 2 }))).status).toBe(400);
    expect(m.adminAddBooking).not.toHaveBeenCalled();
    expect((await add(json("/api/admin/bookings", { ...ADD, date: "2026-12-15", start: 14, hours: 1 }))).status).toBe(201);
  });

  it("503 when the database is down, with nothing about the booking in the body", async () => {
    m.dbDown = true;
    const res = await add(json("/api/admin/bookings", ADD));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ reason: "down" });
  });
});

describe("POST /api/admin/bookings/[id]/reverse", () => {
  beforeEach(() => m.reverseBooking.mockResolvedValue({ ok: true }));
  const url = `/api/admin/bookings/${ID}/reverse`;

  it("needs a session and the origin", async () => {
    expect((await reverse(json(url, { passkey: PASSKEY }, { cookie: "" }), params())).status).toBe(401);
    expect((await reverse(json(url, { passkey: PASSKEY }, { origin: "https://evil.example" }), params())).status).toBe(403);
    expect(m.reverseBooking).not.toHaveBeenCalled();
  });

  it("refuses a wrong passkey (counted towards the sign-in limit)", async () => {
    const res = await reverse(json(url, { passkey: "wrong-passkey-here" }), params());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ reason: "passkey" });
    expect(m.hitLimit.mock.calls[0][1]).toMatch(/^passkey:/);
    expect(m.releaseLimit).not.toHaveBeenCalled();
    expect(m.reverseBooking).not.toHaveBeenCalled();
  });

  it("429 over the limit", async () => {
    m.hitLimit.mockResolvedValue({ ok: false, retryAfterS: 9 });
    const res = await reverse(json(url, { passkey: PASSKEY }), params());
    expect(res.status).toBe(429);
    expect(m.reverseBooking).not.toHaveBeenCalled();
  });

  it("reverses with the passkey and an optional reason", async () => {
    const res = await reverse(json(url, { passkey: PASSKEY, reason: "customer cancelled" }), params());
    expect(res.status).toBe(200);
    expect(m.reverseBooking).toHaveBeenCalledWith({}, ID, "customer cancelled", NOW);
    expect(m.releaseLimit).toHaveBeenCalledTimes(1);
  });

  it("409 when it is not held or confirmed; 404 for a malformed id", async () => {
    m.reverseBooking.mockResolvedValue({ ok: false });
    expect((await reverse(json(url, { passkey: PASSKEY }), params())).status).toBe(409);
    expect((await reverse(json("/api/admin/bookings/x/reverse", { passkey: PASSKEY }), params("nope"))).status).toBe(404);
  });

  it("400 for a body that is not { passkey, reason? }", async () => {
    expect((await reverse(json(url, { passkey: PASSKEY, extra: 1 }), params())).status).toBe(400);
    expect((await reverse(json(url, { passkey: PASSKEY, reason: "x".repeat(300) }), params())).status).toBe(400);
  });
});

describe("GET /api/admin/screenshots/[id]", () => {
  const get = (cookie = session()) => new Request(`${ORIGIN}/api/admin/screenshots/${ID}`, { headers: { cookie } });

  it("401 without a session", async () => {
    const res = await screenshot(get(""), params());
    expect(res.status).toBe(401);
    expect(m.getById).not.toHaveBeenCalled();
  });

  it("streams the screenshot, private and never cached", async () => {
    m.getById.mockResolvedValue({ id: ID, screenshotPath: `screenshots/${ID}.webp` });
    m.getScreenshot.mockResolvedValue({ body: Buffer.from("webp-bytes"), contentType: "image/webp" });
    const res = await screenshot(get(), params());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("webp-bytes");
    expect(m.getScreenshot).toHaveBeenCalledWith(`screenshots/${ID}.webp`);
  });

  it("404 when there is no booking, no screenshot, or it is gone", async () => {
    m.getById.mockResolvedValueOnce(null);
    expect((await screenshot(get(), params())).status).toBe(404);
    m.getById.mockResolvedValueOnce({ id: ID, screenshotPath: null });
    expect((await screenshot(get(), params())).status).toBe(404);
    m.getById.mockResolvedValueOnce({ id: ID, screenshotPath: `screenshots/${ID}.webp` });
    m.getScreenshot.mockResolvedValueOnce(null);
    expect((await screenshot(get(), params())).status).toBe(404);
    expect((await screenshot(get(), params("../etc"))).status).toBe(404);
  });
});
