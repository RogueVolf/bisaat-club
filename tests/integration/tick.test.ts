import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { SEED } from "../../src/content/seed";
import { resetEncryptionKeys } from "../../src/server/crypto/field-encryption";
import { adminAddBooking, attachScreenshot, confirmBooking, getById, holdBooking, type Customer } from "../../src/server/bookings/repository";
import { ipKey } from "../../src/server/bookings/crypto";

const state = vi.hoisted(() => ({ db: null as unknown, failMail: false }));
vi.mock("@/server/db/client", () => ({ getBookingsDb: async () => state.db }));
vi.mock("@/server/content/repository", () => ({ getSiteContent: async () => ({ content: SEED, source: "seed" }) }));
vi.mock("@/server/bookings/mailer", async (orig) => {
  const actual = await orig<typeof import("../../src/server/bookings/mailer")>();
  return {
    ...actual,
    sendMail: (m: Parameters<typeof actual.sendMail>[0]) => {
      if (state.failMail) return Promise.reject(new Error("smtp down"));
      return actual.sendMail(m);
    },
  };
});

import { setOutboxDir } from "../../src/server/bookings/mailer";
import { runTick, sendBookingEmails } from "../../src/server/bookings/tick";

const uri = process.env.MONGODB_URI_TEST;
const MIN = 60_000;
const DATE = "2026-12-16";
const NOW = Date.parse("2026-12-15T10:00:00+05:30");
const START = Date.parse(`${DATE}T18:00:00+05:30`);
const CUSTOMER: Customer = { name: "Ayesha Khan", phone: "+919945205694", email: "ayesha.k@example.com" };
const REF = "412345678901";

describe.skipIf(!uri)("tick (integration)", () => {
  let client: MongoClient;
  let db: Db;
  let outbox: string;
  const dbName = `bisaat_test_${randomBytes(6).toString("hex")}`;
  const saved = { ...process.env };

  const files = async () => (await readdir(outbox)).sort();
  const messages = async () =>
    Promise.all((await files()).map(async (f) => JSON.parse(await readFile(path.join(outbox, f), "utf8")) as { to: string; subject: string; attachments?: unknown[] }));

  async function confirmed(withShot = true): Promise<string> {
    const h = await holdBooking(db, { station: "ps5-sim", date: DATE, hours: [18], amount: 500, customer: CUSTOMER, ipKey: ipKey("ip-a") }, NOW);
    if (!h.ok) throw new Error("hold failed");
    if (withShot) await attachScreenshot(db, h.id, `screenshots/${h.id}.webp`, { ref: REF, amountSeen: true });
    const c = await confirmBooking(db, h.id, REF, "ocr", NOW + MIN);
    if (!c.ok) throw new Error("confirm failed");
    return h.id;
  }

  beforeAll(async () => {
    process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    resetEncryptionKeys();
    delete process.env.GMAIL_USER;
    delete process.env.GMAIL_APP_PASSWORD;
    process.env.OWNER_EMAIL = "owner@example.com";
    outbox = await mkdtemp(path.join(tmpdir(), "outbox-"));
    setOutboxDir(outbox);
    client = new MongoClient(uri as string, { serverSelectionTimeoutMS: 2000 });
    await client.connect();
    db = client.db(dbName);
    state.db = db;
    await seedDatabase(db, { ifEmpty: false });
  });
  afterAll(async () => {
    await db.dropDatabase();
    await client.close();
    await rm(outbox, { recursive: true, force: true });
    process.env = saved;
    resetEncryptionKeys();
  });
  beforeEach(async () => {
    state.failMail = false;
    for (const c of ["bookings", "slotLocks"]) await db.collection(c).deleteMany({});
    for (const f of await files()) await rm(path.join(outbox, f));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("a confirmed booking produces a confirmation and an owner email, once", async () => {
    await confirmed();
    expect(await runTick(NOW + 2 * MIN)).toEqual({ expired: 0, sent: 2, failed: 0, purged: 0 });
    const msgs = await messages();
    expect(msgs.map((m) => m.to).sort()).toEqual(["ayesha.k@example.com", "owner@example.com"]);
    expect(await runTick(NOW + 3 * MIN)).toMatchObject({ sent: 0, failed: 0 });
    expect(await files()).toHaveLength(2);
  });

  it("with no Gmail on a real deployment, every email is skipped, not retried", async () => {
    const env = { NODE_ENV: process.env.NODE_ENV, VERCEL_ENV: process.env.VERCEL_ENV };
    Object.assign(process.env, { NODE_ENV: "production", VERCEL_ENV: "production" });
    try {
      const id = await confirmed();
      expect(await runTick(NOW + 2 * MIN)).toMatchObject({ sent: 0, failed: 0 });
      const { emails } = (await getById(db, id))!;
      expect([emails.confirmation.state, emails.owner.state]).toEqual(["skipped", "skipped"]);
      expect(await runTick(NOW + 3 * MIN)).toMatchObject({ sent: 0, failed: 0 });
      expect(await files()).toHaveLength(0);
    } finally {
      for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });

  it("a customer address that fails validation is skipped, not retried", async () => {
    const a = await adminAddBooking(db, { station: "ps5-sim", date: DATE, hours: [18], name: "Sana", email: "not-an-address" }, NOW);
    const id = a.ok ? a.id : "";
    await runTick(NOW + 2 * MIN);
    expect((await getById(db, id))!.emails.confirmation).toEqual({ state: "skipped", attempts: 1 });
    expect(await runTick(NOW + 3 * MIN)).toMatchObject({ sent: 0, failed: 0 });
    expect(await files()).toHaveLength(0);
  });

  it("sendBookingEmails sends both now, so the tick has nothing left", async () => {
    const id = await confirmed();
    await sendBookingEmails(id);
    expect(await files()).toHaveLength(2);
    const v = (await getById(db, id))!;
    expect([v.emails.confirmation, v.emails.owner]).toEqual([{ state: "sent", attempts: 1 }, { state: "sent", attempts: 1 }]);
    expect(await runTick(NOW + 2 * MIN)).toMatchObject({ sent: 0 });
  });

  it("a tick racing sendBookingEmails sends each email exactly once", async () => {
    const id = await confirmed();
    await Promise.all([sendBookingEmails(id, NOW + 2 * MIN), runTick(NOW + 2 * MIN), runTick(NOW + 2 * MIN)]);
    expect(await files()).toHaveLength(2);
    const v = (await getById(db, id))!;
    expect([v.emails.confirmation, v.emails.owner]).toEqual([{ state: "sent", attempts: 1 }, { state: "sent", attempts: 1 }]);
  });

  it("a fresh claim blocks a tick; a stale claim is retried and counts as an attempt", async () => {
    const id = await confirmed();
    const claimed = (at: number) =>
      db.collection("bookings").updateOne(
        { _id: id as never },
        { $set: { "emails.confirmation.state": "sending", "emails.confirmation.claimedAt": new Date(at), "emails.owner.state": "sent" } },
      );
    await claimed(NOW + 2 * MIN);
    expect(await runTick(NOW + 4 * MIN)).toMatchObject({ sent: 0 });
    expect(await files()).toHaveLength(0);
    expect(await runTick(NOW + 6 * MIN)).toMatchObject({ sent: 1 });
    expect((await messages()).map((m) => m.to)).toEqual(["ayesha.k@example.com"]);
    // 1 lost attempt (the stale claim) + 1 completed send
    expect((await getById(db, id))!.emails.confirmation).toEqual({ state: "sent", attempts: 2 });
  });

  it("sends the reminder once, within 45 minutes of the start", async () => {
    await confirmed();
    await runTick(NOW + 2 * MIN);
    expect(await runTick(START - 46 * MIN)).toMatchObject({ sent: 0 });
    expect(await runTick(START - 44 * MIN)).toMatchObject({ sent: 1 });
    expect((await messages()).filter((m) => m.subject.startsWith("Coming up at"))).toHaveLength(1);
    expect(await runTick(START - 14 * MIN)).toMatchObject({ sent: 0 });
  });

  it("retries a failed send at most 3 times", async () => {
    const id = await confirmed();
    state.failMail = true;
    expect(await runTick(NOW + 2 * MIN)).toMatchObject({ sent: 0, failed: 2 });
    expect(await runTick(NOW + 3 * MIN)).toMatchObject({ failed: 2 });
    expect(await runTick(NOW + 4 * MIN)).toMatchObject({ failed: 2 });
    expect(await runTick(NOW + 5 * MIN)).toMatchObject({ sent: 0, failed: 0 });
    expect((await getById(db, id))!.emails.owner).toEqual({ state: "failed", attempts: 3 });
    state.failMail = false;
    expect(await runTick(NOW + 6 * MIN)).toMatchObject({ sent: 0 });
    expect(await files()).toHaveLength(0);
  });

  it("a failed send recovers on a later tick", async () => {
    await confirmed();
    state.failMail = true;
    await runTick(NOW + 2 * MIN);
    state.failMail = false;
    expect(await runTick(NOW + 3 * MIN)).toMatchObject({ sent: 2, failed: 0 });
  });

  it("expires lapsed holds", async () => {
    const h = await holdBooking(db, { station: "ps5-sim", date: DATE, hours: [19], amount: 500, customer: CUSTOMER, ipKey: ipKey("ip-b") }, NOW);
    expect(h.ok).toBe(true);
    expect(await runTick(NOW + 11 * MIN)).toMatchObject({ expired: 1 });
    expect(await runTick(NOW + 12 * MIN)).toMatchObject({ expired: 0 });
  });

  it("a late payment on taken hours sends the owner a refund notice only", async () => {
    const h = await holdBooking(db, { station: "ps5-sim", date: DATE, hours: [18], amount: 500, customer: CUSTOMER, ipKey: ipKey("ip-a") }, NOW);
    if (!h.ok) throw new Error("hold");
    await attachScreenshot(db, h.id, `screenshots/${h.id}.webp`, { ref: REF, amountSeen: true });
    await runTick(NOW + 11 * MIN);
    const other = await holdBooking(db, { station: "ps5-sim", date: DATE, hours: [18], amount: 500, customer: CUSTOMER, ipKey: ipKey("ip-b") }, NOW + 12 * MIN);
    expect(other.ok).toBe(true);
    // The first customer pays late; their confirm finds the hours taken, so they stay expired with a late-payment flag.
    await db.collection("bookings").updateOne({ _id: h.id as never }, { $set: { flags: ["late-payment"] } });
    await sendBookingEmails(h.id);
    const msgs = await messages();
    expect(msgs).toHaveLength(1);
    expect(msgs[0].subject).toMatch(/^Refund needed/);
    expect(msgs[0].to).toBe("owner@example.com");
  });
});
