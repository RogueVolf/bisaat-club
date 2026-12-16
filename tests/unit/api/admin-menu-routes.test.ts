import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  addMenuItem: vi.fn(),
  updateMenuItem: vi.fn(),
  removeMenuItem: vi.fn(),
  dbDown: false,
}));

vi.mock("@/server/db/client", () => ({
  getBookingsDb: async () => {
    if (m.dbDown) throw new Error("down");
    return {};
  },
}));
vi.mock("@/server/site-url", () => ({ siteUrl: async () => new URL("https://bisaat.club") }));
vi.mock("@/server/menu/repository", () => ({
  addMenuItem: m.addMenuItem,
  updateMenuItem: m.updateMenuItem,
  removeMenuItem: m.removeMenuItem,
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { POST as add } from "@/app/api/admin/menu/route";
import { POST as update } from "@/app/api/admin/menu/[id]/route";
import { POST as remove } from "@/app/api/admin/menu/[id]/delete/route";
import { issueSession } from "@/server/admin/session";

const ORIGIN = "https://bisaat.club";
const PASSKEY = "correct-horse-battery-staple";
const ID = "65a1b2c3d4e5f60718293a4b";
const params = (id = ID) => ({ params: Promise.resolve({ id }) });

const session = () => `bc_admin=${issueSession(Date.now())}`;
const json = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie: session(), ...headers },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSKEY", PASSKEY);
  vi.stubEnv("ADMIN_SESSION_SECRET", "a-session-secret-of-some-length");
  vi.stubEnv("VERCEL", "");
  m.dbDown = false;
  for (const f of Object.values(m)) if (vi.isMockFunction(f)) f.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const ADD = { name: "Filter coffee", category: "Coffee", price: "₹60" };

describe("POST /api/admin/menu", () => {
  beforeEach(() => m.addMenuItem.mockResolvedValue(ID));

  it("needs a session, then the origin", async () => {
    expect((await add(json("/api/admin/menu", ADD, { cookie: "" }))).status).toBe(401);
    expect((await add(json("/api/admin/menu", ADD, { cookie: "bc_admin=v1.1.forged" }))).status).toBe(401);
    expect((await add(json("/api/admin/menu", ADD, { origin: "https://evil.example" }))).status).toBe(403);
    expect(m.addMenuItem).not.toHaveBeenCalled();
  });

  it("refuses when admin is not configured", async () => {
    // Build the signed-in request while configured, then turn admin off.
    const req = json("/api/admin/menu", ADD);
    vi.stubEnv("ADMIN_SESSION_SECRET", "");
    expect((await add(req)).status).toBe(403);
    expect(m.addMenuItem).not.toHaveBeenCalled();
  });

  it("adds an item, defaulting category, price and availability", async () => {
    const res = await add(json("/api/admin/menu", { name: "Water" }));
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.json()).toEqual({ id: ID });
    expect(m.addMenuItem).toHaveBeenCalledWith({}, { name: "Water", category: "", price: "", available: true }, expect.any(Number));
  });

  it("trims the fields", async () => {
    await add(json("/api/admin/menu", { name: "  Masala chai ", category: " Tea ", price: " ₹40 " }));
    expect(m.addMenuItem.mock.calls[0][1]).toMatchObject({ name: "Masala chai", category: "Tea", price: "₹40" });
  });

  it.each([
    ["empty name", { name: "  " }],
    ["missing name", { category: "Tea" }],
    ["name too long", { name: "x".repeat(81) }],
    ["extra field", { name: "ok", stock: 5 }],
  ])("400 on %s", async (_label, body) => {
    const res = await add(json("/api/admin/menu", body));
    expect(res.status).toBe(400);
    expect(m.addMenuItem).not.toHaveBeenCalled();
  });

  it("503 when the database is down", async () => {
    m.dbDown = true;
    expect((await add(json("/api/admin/menu", ADD))).status).toBe(503);
  });
});

describe("POST /api/admin/menu/[id]", () => {
  beforeEach(() => m.updateMenuItem.mockResolvedValue(true));

  it("needs a session and the origin", async () => {
    expect((await update(json(`/api/admin/menu/${ID}`, { available: false }, { cookie: "" }), params())).status).toBe(401);
    expect((await update(json(`/api/admin/menu/${ID}`, { available: false }, { origin: "https://evil.example" }), params())).status).toBe(403);
    expect(m.updateMenuItem).not.toHaveBeenCalled();
  });

  it("updates the given fields", async () => {
    const res = await update(json(`/api/admin/menu/${ID}`, { name: "Cold coffee", available: false }), params());
    expect(res.status).toBe(200);
    expect(m.updateMenuItem).toHaveBeenCalledWith({}, ID, { name: "Cold coffee", available: false }, expect.any(Number));
  });

  it("404 when no item has that id", async () => {
    m.updateMenuItem.mockResolvedValue(false);
    expect((await update(json(`/api/admin/menu/${ID}`, { available: true }), params())).status).toBe(404);
  });

  it.each([
    ["empty body", {}],
    ["empty name", { name: " " }],
    ["extra field", { colour: "red" }],
  ])("400 on %s", async (_label, body) => {
    expect((await update(json(`/api/admin/menu/${ID}`, body), params())).status).toBe(400);
    expect(m.updateMenuItem).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/menu/[id]/delete", () => {
  beforeEach(() => m.removeMenuItem.mockResolvedValue(true));

  it("needs a session and the origin", async () => {
    expect((await remove(json(`/api/admin/menu/${ID}/delete`, {}, { cookie: "" }), params())).status).toBe(401);
    expect((await remove(json(`/api/admin/menu/${ID}/delete`, {}, { origin: "https://evil.example" }), params())).status).toBe(403);
    expect(m.removeMenuItem).not.toHaveBeenCalled();
  });

  it("removes the item", async () => {
    const res = await remove(json(`/api/admin/menu/${ID}/delete`, {}), params());
    expect(res.status).toBe(200);
    expect(m.removeMenuItem).toHaveBeenCalledWith({}, ID);
  });

  it("404 when no item has that id", async () => {
    m.removeMenuItem.mockResolvedValue(false);
    expect((await remove(json(`/api/admin/menu/${ID}/delete`, {}), params())).status).toBe(404);
  });

  it("503 when the database is down", async () => {
    m.dbDown = true;
    expect((await remove(json(`/api/admin/menu/${ID}/delete`, {}), params())).status).toBe(503);
  });
});
