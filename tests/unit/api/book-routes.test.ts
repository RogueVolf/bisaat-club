import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEED } from "@/content/seed";

const m = vi.hoisted(() => ({
  open: vi.fn(() => true),
  holdBooking: vi.fn(),
  getById: vi.fn(),
  attachScreenshot: vi.fn(),
  confirmBooking: vi.fn(),
  hitLimit: vi.fn(async () => ({ ok: true, retryAfterS: 0 })),
  normalizeScreenshot: vi.fn(async () => Buffer.from("webp")),
  putScreenshot: vi.fn(async () => "screenshots/x.webp"),
  readPaymentText: vi.fn(async () => ""),
  sendBookingEmails: vi.fn(async () => {}),
  after: vi.fn(),
  settings: null as unknown as typeof SEED.settings,
}));

vi.mock("@/server/bookings/open", () => ({ bookingOpen: m.open, QR_PUBLIC_PATH: "/pay/upi-qr.png" }));
vi.mock("@/server/db/client", () => ({ getBookingsDb: async () => ({}) }));
vi.mock("@/server/site-url", () => ({ siteUrl: async () => new URL("https://bisaat.club") }));
vi.mock("@/server/content/repository", () => ({
  getSiteContent: async () => ({ content: { ...SEED, settings: m.settings }, source: "fallback" }),
}));
vi.mock("@/server/bookings/rate-limit", () => ({ hitLimit: m.hitLimit }));
vi.mock("@/server/bookings/repository", () => ({
  holdBooking: m.holdBooking, getById: m.getById, attachScreenshot: m.attachScreenshot, confirmBooking: m.confirmBooking,
}));
vi.mock("@/server/bookings/screenshots", async () => {
  const actual = await vi.importActual<typeof import("@/server/bookings/screenshots")>("@/server/bookings/screenshots");
  return { ...actual, normalizeScreenshot: m.normalizeScreenshot, putScreenshot: m.putScreenshot };
});
vi.mock("@/server/bookings/ocr", () => ({ readPaymentText: m.readPaymentText }));
vi.mock("@/server/bookings/tick", () => ({ sendBookingEmails: m.sendBookingEmails }));
vi.mock("next/server", () => ({ after: m.after }));

import { POST as hold } from "@/app/api/book/hold/route";
import { POST as screenshot } from "@/app/api/book/[id]/screenshot/route";
import { POST as confirm } from "@/app/api/book/[id]/confirm/route";
import { InvalidImageError } from "@/server/bookings/screenshots";
import { holdProof } from "@/server/bookings/crypto";

const ID = "65a1b2c3d4e5f60718293a4b";
const ORIGIN = "https://bisaat.club";
const NOW = Date.parse("2026-12-15T10:00:00+05:30");
const BODY = { station: "ps5-sim", date: "2026-12-19", start: 16, hours: 2, name: " Ayesha Khan ", phone: "+91 99452-05694", email: "ayesha@example.com" };

const json = (url: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const withCookie = (id = ID) => ({ origin: ORIGIN, cookie: `other=1; bc_hold_${id}=${holdProof(id)}` });
const params = (id = ID) => ({ params: Promise.resolve({ id }) });
function upload(headers: Record<string, string> = withCookie()) {
  const form = new FormData();
  form.append("file", new Blob([Buffer.from("jpeg bytes")], { type: "image/jpeg" }), "s.jpg");
  return new Request(`${ORIGIN}/api/book/${ID}/screenshot`, { method: "POST", headers, body: form });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubEnv("DATA_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  m.settings = { ...SEED.settings };
  m.open.mockReturnValue(true);
  m.hitLimit.mockResolvedValue({ ok: true, retryAfterS: 0 });
  m.getById.mockResolvedValue({ id: ID, ref: "BC-TEST", amount: 1300, status: "held", flags: [] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("POST /api/book/hold", () => {
  it("503 when booking is off, 403 without the site's origin", async () => {
    m.open.mockReturnValue(false);
    expect((await hold(json(`${ORIGIN}/api/book/hold`, BODY))).status).toBe(503);
    m.open.mockReturnValue(true);
    expect((await hold(json(`${ORIGIN}/api/book/hold`, BODY, {}))).status).toBe(403);
    expect((await hold(json(`${ORIGIN}/api/book/hold`, BODY, { origin: "https://evil.example" }))).status).toBe(403);
    expect(m.holdBooking).not.toHaveBeenCalled();
  });

  it("holds with the price, a normalised phone and the hold minutes; 201 with the UPI link and an HttpOnly hold cookie", async () => {
    m.settings = { ...SEED.settings, upiId: "bisaat.club@okaxis", upiName: "Bisaat Club" };
    m.holdBooking.mockResolvedValue({ ok: true, id: ID, ref: "BC-7K2Q", holdExpiresAt: new Date(NOW + 600_000) });
    const res = await hold(json(`${ORIGIN}/api/book/hold`, BODY));
    expect(res.status).toBe(201);
    const input = m.holdBooking.mock.calls[0][1];
    expect(input).toMatchObject({
      station: "ps5-sim", date: "2026-12-19", hours: [16, 17], amount: 1300, holdMinutes: 10,
      customer: { name: "Ayesha Khan", phone: "+919945205694", email: "ayesha@example.com" },
    });
    expect(input.ipKey).toMatch(/^[0-9a-f]{64}$/);
    const body = await res.json();
    expect(body).toEqual({
      id: ID, ref: "BC-7K2Q", amount: 1300, holdExpiresAt: new Date(NOW + 600_000).toISOString(),
      upi: { qr: "/pay/upi-qr.png", link: "upi://pay?pa=bisaat.club%40okaxis&pn=Bisaat%20Club&am=1300&cu=INR&tn=BC-7K2Q" },
    });
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`bc_hold_${ID}=${holdProof(ID)}`);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/book/);
    expect(cookie).toMatch(/Secure/);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("has no UPI link without a UPI ID", async () => {
    m.holdBooking.mockResolvedValue({ ok: true, id: ID, ref: "BC-7K2Q", holdExpiresAt: new Date(NOW + 600_000) });
    expect((await (await hold(json(`${ORIGIN}/api/book/hold`, BODY))).json()).upi.link).toBeNull();
  });

  it("400 names the bad fields and never echoes them", async () => {
    const res = await hold(json(`${ORIGIN}/api/book/hold`, { ...BODY, phone: "12345", email: "nope", name: "" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.fields.sort()).toEqual(["email", "name", "phone"]);
    expect(JSON.stringify(body)).not.toContain("12345");
  });

  it("400 for a slot outside the rules", async () => {
    const res = await hold(json(`${ORIGIN}/api/book/hold`, { ...BODY, start: 22, hours: 2 }));
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("hours");
  });

  it("409 with the taken hours, 429 for too many holds or the rate limit", async () => {
    m.holdBooking.mockResolvedValueOnce({ ok: false, reason: "taken", hours: [17] });
    const taken = await hold(json(`${ORIGIN}/api/book/hold`, BODY));
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ reason: "taken", hours: [17] });
    m.holdBooking.mockResolvedValueOnce({ ok: false, reason: "too-many-holds" });
    expect((await hold(json(`${ORIGIN}/api/book/hold`, BODY))).status).toBe(429);
    m.hitLimit.mockResolvedValueOnce({ ok: false, retryAfterS: 12 });
    const limited = await hold(json(`${ORIGIN}/api/book/hold`, BODY));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("12");
    expect(m.hitLimit.mock.calls.at(-1)!.slice(2)).toEqual([20, 60_000]);
  });
});

describe("POST /api/book/<id>/screenshot", () => {
  it("needs the hold cookie for this booking", async () => {
    expect((await screenshot(upload({ origin: ORIGIN }), params())).status).toBe(404);
    expect((await screenshot(upload({ origin: ORIGIN, cookie: `bc_hold_${ID}=${holdProof("65a1b2c3d4e5f60718293a4c")}` }), params())).status).toBe(404);
    expect(m.attachScreenshot).not.toHaveBeenCalled();
  });

  it("stores, reads the ID and returns only the ID", async () => {
    m.readPaymentText.mockResolvedValueOnce("Paid ₹1,300 to Bisaat Club. UPI transaction ID 412345678901 from test.customer@fakebank");
    const res = await screenshot(upload(), params());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ref: "412345678901" });
    expect(m.attachScreenshot).toHaveBeenCalledWith({}, ID, "screenshots/x.webp", { ref: "412345678901", amountSeen: true });
    expect(m.hitLimit.mock.calls[0].slice(2)).toEqual([10, 60_000]);
  });

  it("400 for an image that does not decode", async () => {
    m.normalizeScreenshot.mockRejectedValueOnce(new InvalidImageError());
    const res = await screenshot(upload(), params());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ reason: "invalid-image" });
  });

  it("still attaches when storing fails, and reads no ID when OCR throws", async () => {
    m.putScreenshot.mockRejectedValueOnce(new Error("blob down"));
    m.readPaymentText.mockRejectedValueOnce(new Error("worker terminated"));
    const res = await screenshot(upload(), params());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ref: null });
    expect(m.attachScreenshot).toHaveBeenCalledWith({}, ID, null, { ref: null, amountSeen: false });
  });
});

describe("POST /api/book/<id>/confirm", () => {
  const url = `${ORIGIN}/api/book/${ID}/confirm`;

  it("200 with the confirmation page and the emails sent after the response", async () => {
    m.confirmBooking.mockResolvedValue({ ok: true, token: "tok_tok_tok_tok_tok_12" });
    const res = await confirm(json(url, { upiRef: "4123 4567 8901", source: "ocr" }, withCookie()), params());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ doneUrl: "/book/done/tok_tok_tok_tok_tok_12" });
    expect(m.confirmBooking).toHaveBeenCalledWith({}, ID, "412345678901", "ocr", NOW);
    expect(m.after).toHaveBeenCalledTimes(1);
    await m.after.mock.calls[0][0]();
    expect(m.sendBookingEmails).toHaveBeenCalledWith(ID);
  });

  it("409 with the reason; a late payment still emails the owner", async () => {
    for (const reason of ["duplicate-ref", "no-screenshot", "taken-late"]) {
      m.confirmBooking.mockResolvedValueOnce({ ok: false, reason });
      const res = await confirm(json(url, { upiRef: "412345678901", source: "typed" }, withCookie()), params());
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ reason });
    }
    expect(m.after).toHaveBeenCalledTimes(1);
  });

  it("400 unless the ID is 12 digits; 404 without the hold cookie or for a bad id", async () => {
    expect((await confirm(json(url, { upiRef: "12345", source: "typed" }, withCookie()), params())).status).toBe(400);
    expect((await confirm(json(url, { upiRef: "412345678901", source: "typed" }), params())).status).toBe(404);
    expect((await confirm(json(url, { upiRef: "412345678901", source: "typed" }, withCookie()), params("xyz"))).status).toBe(404);
    expect(m.confirmBooking).not.toHaveBeenCalled();
  });
});
