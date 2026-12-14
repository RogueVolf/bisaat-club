import { randomBytes } from "node:crypto";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { resetEncryptionKeys } from "../../src/server/crypto/field-encryption";
import {
  adminAddBooking, attachScreenshot, availability, confirmBooking, dueEmails, expireHolds, getById, getByToken,
  holdBooking, listDay, lockTestHooks, markEmail, markScreenshotDeleted, purgeOld, reverseBooking, type Customer,
} from "../../src/server/bookings/repository";
import { hitLimit, releaseLimit } from "../../src/server/bookings/rate-limit";
import { ipKey } from "../../src/server/bookings/crypto";

const uri = process.env.MONGODB_URI_TEST;

const MIN = 60_000;
const DATE = "2026-12-16";
// 2026-12-15 10:00 IST
const NOW = Date.parse("2026-12-15T10:00:00+05:30");
const startOf = (date: string, hour: number) => Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00+05:30`);

const CUSTOMER: Customer = { name: "Ayesha Khan", phone: "+919945205694", email: "ayesha.k@example.com" };
const REF1 = "412345678901";
const REF2 = "498765432109";

describe.skipIf(!uri)("booking repository (integration)", () => {
  let client: MongoClient;
  let db: Db;
  const dbName = `bisaat_test_${randomBytes(6).toString("hex")}`;
  const savedKey = process.env.DATA_ENCRYPTION_KEY;

  /** `ipKey` here is a test IP label; it is hashed like the routes will. */
  const hold = (over: Partial<Parameters<typeof holdBooking>[1]> = {}, now = NOW) =>
    holdBooking(
      db,
      { station: "ps5-sim", date: DATE, hours: [18], amount: 500, customer: CUSTOMER, ...over, ipKey: ipKey(over.ipKey ?? "ip-a") },
      now,
    );

  async function heldId(over: Partial<Parameters<typeof holdBooking>[1]> = {}, now = NOW) {
    const r = await hold(over, now);
    if (!r.ok) throw new Error(`hold failed: ${r.reason}`);
    return r.id;
  }

  /** Holds, attaches a screenshot and confirms; returns the id. */
  async function confirmedId(over: Partial<Parameters<typeof holdBooking>[1]> = {}, ref = REF1, now = NOW) {
    const id = await heldId(over, now);
    await attachScreenshot(db, id, `screens/${id}.webp`, { ref, amountSeen: true });
    const c = await confirmBooking(db, id, ref, "ocr", now + MIN);
    if (!c.ok) throw new Error(`confirm failed: ${c.reason}`);
    return id;
  }

  const locks = () => db.collection("slotLocks").find({}).toArray();

  beforeAll(async () => {
    process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    resetEncryptionKeys();
    client = new MongoClient(uri as string, { serverSelectionTimeoutMS: 2000 });
    await client.connect();
    db = client.db(dbName);
    await seedDatabase(db, { ifEmpty: false });
  });
  afterAll(async () => {
    await db.dropDatabase();
    await client.close();
    if (savedKey === undefined) delete process.env.DATA_ENCRYPTION_KEY;
    else process.env.DATA_ENCRYPTION_KEY = savedKey;
    resetEncryptionKeys();
  });
  beforeEach(async () => {
    for (const c of ["bookings", "slotLocks", "rateLimits"]) await db.collection(c).deleteMany({});
  });

  it("10 parallel holds on the same hour: exactly 1 succeeds", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => hold({ ipKey: `ip-${i}` })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((r) => !r.ok)) expect(r).toEqual({ ok: false, reason: "taken", hours: [18] });
    expect(await locks()).toHaveLength(1);
    expect(await db.collection("bookings").countDocuments()).toBe(1);
  });

  it("10 parallel holds on overlapping hours: exactly 1 succeeds and no stray locks", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => hold({ ipKey: `ip-${i}`, hours: i % 2 ? [17, 18] : [18, 19] })),
    );
    const ok = results.filter((r) => r.ok);
    expect(ok).toHaveLength(1);
    const winner = (await db.collection("bookings").findOne({}))!;
    expect((await locks()).map((l) => l.bookingId)).toEqual(winner.hours.map(() => winner._id));
  });

  it("a hold overlapping on one hour fails with that hour listed and leaves no stray locks", async () => {
    const first = await heldId({ hours: [18, 19] });
    const r = await hold({ hours: [16, 17, 18], ipKey: "ip-b" });
    expect(r).toEqual({ ok: false, reason: "taken", hours: [18] });
    const ls = await locks();
    expect(ls.map((l) => l._id).sort()).toEqual(["ps5-sim:2026-12-16:18", "ps5-sim:2026-12-16:19"]);
    expect(ls.every((l) => l.bookingId === first)).toBe(true);
    expect(await db.collection("bookings").countDocuments()).toBe(1);
    // Other stations and dates are unaffected.
    expect((await hold({ station: "xbox-sim", hours: [18] })).ok).toBe(true);
  });

  it("a hold stores its expiry and shows in availability; an expired hold's hour can be held by someone else", async () => {
    const r = await hold({ hours: [18, 19] });
    expect(r.ok && r.holdExpiresAt.getTime()).toBe(NOW + 10 * MIN);
    expect(r.ok && r.ref).toMatch(/^BC-[2-9A-HJ-NP-Z]{4}$/);
    expect((await availability(db, DATE, NOW))["ps5-sim"]).toEqual([18, 19]);
    expect(await availability(db, DATE, NOW + 11 * MIN)).toEqual({ "ps5-couch": [], "ps5-sim": [], "xbox-sim": [] });

    const later = NOW + 11 * MIN;
    expect((await hold({ hours: [18], ipKey: "ip-b" }, NOW + 5 * MIN)).ok).toBe(false);
    const second = await hold({ hours: [19, 20], ipKey: "ip-b" }, later);
    expect(second.ok).toBe(true);
    const ls = await locks();
    const byId = Object.fromEntries(ls.map((l) => [l._id, l]));
    expect(byId["ps5-sim:2026-12-16:19"].bookingId).toBe(second.ok && second.id);
    expect(byId["ps5-sim:2026-12-16:19"].expiresAt.getTime()).toBe(later + 10 * MIN);
  });

  /** Deletes the given lock once, between the duplicate insert and the takeover (as expireHolds or a reverse could). */
  async function vanishOnce(id: string, run: () => Promise<unknown>) {
    let fired = 0;
    lockTestHooks.beforeTakeover = async (lock) => {
      if (lock !== id || fired++) return;
      await db.collection("slotLocks").deleteOne({ _id: id as never });
    };
    try {
      return await run();
    } finally {
      delete lockTestHooks.beforeTakeover;
    }
  }

  it("a lapsed lock deleted mid-takeover is still taken by a new hold", async () => {
    await heldId({ hours: [18] });
    const r = (await vanishOnce("ps5-sim:2026-12-16:18", () => hold({ hours: [18, 19], ipKey: "ip-b" }, NOW + 11 * MIN))) as Awaited<ReturnType<typeof hold>>;
    expect(r.ok).toBe(true);
    const ls = await locks();
    expect(ls.map((l) => l._id).sort()).toEqual(["ps5-sim:2026-12-16:18", "ps5-sim:2026-12-16:19"]);
    expect(ls.every((l) => l.bookingId === (r.ok && r.id))).toBe(true);
  });

  it("a late confirm whose own lapsed lock is deleted mid-takeover still confirms", async () => {
    const id = await heldId({ hours: [18, 19] });
    await attachScreenshot(db, id, "screens/r.webp", { ref: REF1, amountSeen: true });
    const c = await vanishOnce("ps5-sim:2026-12-16:18", () => confirmBooking(db, id, REF1, "ocr", NOW + 12 * MIN));
    expect(c).toMatchObject({ ok: true });
    const v = (await getById(db, id))!;
    expect([v.status, v.flags]).toEqual(["confirmed", ["late-payment"]]);
    expect((await locks()).every((l) => l.bookingId === id && !("expiresAt" in l))).toBe(true);
    expect(await locks()).toHaveLength(2);
  });

  it("taken reports the hour that conflicts, not the first requested", async () => {
    await heldId({ hours: [20] });
    expect(await hold({ hours: [18, 19, 20], ipKey: "ip-b" })).toEqual({ ok: false, reason: "taken", hours: [20] });
    expect(await locks()).toHaveLength(1);
  });

  it("a 6th live hold from one ipKey gives too-many-holds; expired holds do not count", async () => {
    for (let h = 11; h <= 15; h++) expect((await hold({ hours: [h] })).ok).toBe(true);
    expect(await hold({ hours: [16] })).toEqual({ ok: false, reason: "too-many-holds" });
    expect((await hold({ hours: [16], ipKey: "ip-other" })).ok).toBe(true);
    expect((await hold({ hours: [17] }, NOW + 11 * MIN)).ok).toBe(true);
  });

  it("confirm before the screenshot gives no-screenshot; then confirm sets the token", async () => {
    const id = await heldId();
    expect(await confirmBooking(db, id, REF1, "ocr", NOW + MIN)).toEqual({ ok: false, reason: "no-screenshot" });
    await attachScreenshot(db, id, "screens/a.webp", { ref: REF1, amountSeen: true });
    const c = await confirmBooking(db, id, REF1, "ocr", NOW + 2 * MIN);
    expect(c.ok).toBe(true);
    const token = c.ok ? c.token : "";
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const raw = (await db.collection("bookings").findOne({ _id: id as never }))!;
    expect(raw.token).toBe(token);
    expect(raw.status).toBe("confirmed");
    expect((await locks()).every((l) => !("expiresAt" in l))).toBe(true);

    expect(await getByToken(db, token)).toEqual({
      ref: raw.ref, station: "ps5-sim", date: DATE, hours: [18], amount: 500, firstName: "Ayesha",
    });
    expect(await getByToken(db, "nope")).toBeNull();
    const v = (await getById(db, id))!;
    expect(v).toMatchObject({
      id, status: "confirmed", source: "online", customer: CUSTOMER, upiRef: REF1, upiRefSource: "ocr",
      screenshotPath: "screens/a.webp", flags: [],
    });
    expect(v.confirmedAt?.getTime()).toBe(NOW + 2 * MIN);
    expect(await confirmBooking(db, id, REF1, "ocr", NOW + 3 * MIN)).toEqual({ ok: false, reason: "already" });
    expect(await confirmBooking(db, "000000000000000000000000", REF1, "ocr", NOW)).toEqual({ ok: false, reason: "not-found" });
    // A confirmed lock never expires: nobody can take the hour over later.
    expect(await hold({ ipKey: "ip-b" }, NOW + 60 * MIN)).toEqual({ ok: false, reason: "taken", hours: [18] });
  });

  it("getByToken returns nothing for a held booking", async () => {
    const id = await heldId();
    const raw = (await db.collection("bookings").findOne({ _id: id as never }))!;
    expect(await getByToken(db, raw.token)).toBeNull();
  });

  it("flags a typed ref, an ocr claim that does not match the screenshot, a missing amount and a failed store", async () => {
    const typed = await heldId({ hours: [11] });
    await attachScreenshot(db, typed, null, { ref: null, amountSeen: false });
    expect((await confirmBooking(db, typed, REF1, "typed", NOW + MIN)).ok).toBe(true);
    const t = (await getById(db, typed))!;
    expect(t.flags.sort()).toEqual(["amount-not-seen", "no-screenshot", "typed-ref"]);
    expect(t.screenshotPath).toBeNull();
    expect(t.upiRefSource).toBe("typed");

    const claimed = await heldId({ hours: [12] });
    await attachScreenshot(db, claimed, "screens/b.webp", { ref: "411111111111", amountSeen: true });
    expect((await confirmBooking(db, claimed, REF2, "ocr", NOW + MIN)).ok).toBe(true);
    const c = (await getById(db, claimed))!;
    expect(c.upiRefSource).toBe("typed");
    expect(c.flags).toEqual(["typed-ref"]);
  });

  it("the same ref on a second booking, even after reversing the first, gives duplicate-ref", async () => {
    const first = await confirmedId();
    expect(await reverseBooking(db, first, "test", NOW + 2 * MIN)).toEqual({ ok: true });
    const second = await heldId({ hours: [19] });
    await attachScreenshot(db, second, "screens/c.webp", { ref: REF1, amountSeen: true });
    expect(await confirmBooking(db, second, REF1, "ocr", NOW + 3 * MIN)).toEqual({ ok: false, reason: "duplicate-ref" });
    // The failed confirm keeps the second booking's hold intact.
    expect((await locks()).map((l) => l.bookingId)).toEqual([second]);
    expect((await confirmBooking(db, second, REF2, "ocr", NOW + 4 * MIN)).ok).toBe(true);
  });

  it("late payment: confirms with late-payment when the hours are still free", async () => {
    const id = await heldId({ hours: [18, 19] });
    await attachScreenshot(db, id, "screens/d.webp", { ref: REF1, amountSeen: true });
    // Lapsed but untouched: the locks are still this booking's.
    const c = await confirmBooking(db, id, REF1, "ocr", NOW + 12 * MIN);
    expect(c.ok).toBe(true);
    expect((await getById(db, id))!.flags).toEqual(["late-payment"]);
    expect((await locks()).every((l) => l.bookingId === id && !("expiresAt" in l))).toBe(true);

    // Lapsed and released by the job: the locks are gone and are re-taken.
    const id2 = await heldId({ hours: [20], ipKey: "ip-b" });
    await attachScreenshot(db, id2, "screens/e.webp", { ref: REF2, amountSeen: true });
    expect(await expireHolds(db, NOW + 11 * MIN)).toBe(1);
    expect((await getById(db, id2))!.status).toBe("expired");
    expect(await db.collection("slotLocks").countDocuments({ bookingId: id2 })).toBe(0);
    expect((await confirmBooking(db, id2, REF2, "ocr", NOW + 13 * MIN)).ok).toBe(true);
    const v2 = (await getById(db, id2))!;
    expect([v2.status, v2.flags]).toEqual(["confirmed", ["late-payment"]]);
    expect((await availability(db, DATE, NOW + 13 * MIN))["ps5-sim"]).toEqual([18, 19, 20]);
  });

  it("late payment: when the hours are someone else's, it expires with late-payment and returns taken-late", async () => {
    const id = await heldId({ hours: [18, 19] });
    await attachScreenshot(db, id, "screens/f.webp", { ref: REF1, amountSeen: true });
    const other = await heldId({ hours: [19], ipKey: "ip-b" }, NOW + 11 * MIN);
    expect(await confirmBooking(db, id, REF1, "ocr", NOW + 12 * MIN)).toEqual({ ok: false, reason: "taken-late" });
    const v = (await getById(db, id))!;
    expect(v.status).toBe("expired");
    expect(v.flags).toContain("late-payment");
    // The ref is kept for the refund and stays used.
    expect(v.upiRef).toBe(REF1);
    // Its own lapsed lock on 18 is released; the other booking keeps 19.
    expect((await locks()).map((l) => [l._id, l.bookingId])).toEqual([["ps5-sim:2026-12-16:19", other]]);
    expect(await confirmBooking(db, id, REF1, "ocr", NOW + 13 * MIN)).toEqual({ ok: false, reason: "taken-late" });
    // The owner is told a refund is needed.
    expect(await dueEmails(db, NOW + 13 * MIN)).toEqual([{ id, kind: "owner" }]);
  });

  it("reverse frees the hours of held and confirmed bookings, and skips the reminder", async () => {
    const c = await confirmedId({ hours: [18, 19] });
    const h = await heldId({ hours: [20], ipKey: "ip-b" });
    expect((await availability(db, DATE, NOW + MIN))["ps5-sim"]).toEqual([18, 19, 20]);
    expect(await reverseBooking(db, c, "customer cancelled", NOW + 2 * MIN)).toEqual({ ok: true });
    expect(await reverseBooking(db, h, undefined, NOW + 2 * MIN)).toEqual({ ok: true });
    expect(await reverseBooking(db, h, undefined, NOW + 2 * MIN)).toEqual({ ok: false });
    expect((await availability(db, DATE, NOW + 2 * MIN))["ps5-sim"]).toEqual([]);
    expect(await locks()).toEqual([]);
    const v = (await getById(db, c))!;
    expect(v).toMatchObject({ status: "reversed", reverseReason: "customer cancelled" });
    expect(v.reversedAt?.getTime()).toBe(NOW + 2 * MIN);
    expect(v.emails.reminder.state).toBe("skipped");
    expect((await hold({ hours: [18, 19, 20], ipKey: "ip-c" }, NOW + 3 * MIN)).ok).toBe(true);
  });

  it("the stored documents contain no plaintext name, phone, email or ref", async () => {
    await confirmedId();
    await adminAddBooking(db, { station: "xbox-sim", date: DATE, hours: [12], name: "Rahul Verma", phone: "+919812345678", email: "Rahul.V@Example.com" }, NOW);
    const raw = JSON.stringify([
      ...(await db.collection("bookings").find({}).toArray()),
      ...(await locks()),
    ]);
    // Case-sensitive, whole values: short case-insensitive words could occur by chance in random ciphertext.
    for (const secret of ["Ayesha", "9945205694", "ayesha.k@example.com", REF1, "Rahul", "9812345678", "rahul.v@example.com", "Rahul.V@Example.com"]) {
      expect(raw.includes(secret), secret).toBe(false);
    }
    // The validator itself refuses plaintext in a personal field, and a null upiRefHash.
    const col = db.collection("bookings");
    const doc = (await col.findOne({ source: "online" }))!;
    await expect(col.updateOne({ _id: doc._id }, { $set: { name: "Ayesha Khan" } })).rejects.toMatchObject({ code: 121 });
    await expect(col.updateOne({ _id: doc._id }, { $set: { upiRef: "412345678901" } })).rejects.toMatchObject({ code: 121 });
    await expect(col.updateOne({ _id: doc._id }, { $set: { upiRefHash: null } })).rejects.toMatchObject({ code: 121 });
  });

  it("the PS5 couch station takes two bookings an hour, and is taken only when both are used", async () => {
    const couch = { station: "ps5-couch" as const, hours: [18, 19] };
    const first = await confirmedId(couch);
    expect((await availability(db, DATE, NOW + 2 * MIN))["ps5-couch"]).toEqual([]);
    const second = await heldId({ ...couch, hours: [19], ipKey: "ip-b" }, NOW + 2 * MIN);
    expect((await availability(db, DATE, NOW + 3 * MIN))["ps5-couch"]).toEqual([19]);
    // A third booking gets 18 (one unit free) but not 19.
    expect(await hold({ ...couch, ipKey: "ip-c" }, NOW + 3 * MIN)).toEqual({ ok: false, reason: "taken", hours: [19] });
    expect((await hold({ station: "ps5-couch", hours: [18], ipKey: "ip-c" }, NOW + 3 * MIN)).ok).toBe(true);
    expect((await availability(db, DATE, NOW + 4 * MIN))["ps5-couch"]).toEqual([18, 19]);
    // Confirming keeps the booking on the unit it holds: one lock per hour per booking.
    await attachScreenshot(db, second, `screens/${second}.webp`, { ref: REF2, amountSeen: true });
    expect((await confirmBooking(db, second, REF2, "ocr", NOW + 5 * MIN)).ok).toBe(true);
    const all = await locks();
    expect(all.filter((l) => l.bookingId === first).length).toBe(2);
    expect(all.filter((l) => l.bookingId === second).length).toBe(1);
    expect(all.length).toBe(4);
    // Reversing one frees one unit.
    await reverseBooking(db, first, undefined, NOW + 6 * MIN);
    expect((await availability(db, DATE, NOW + 6 * MIN))["ps5-couch"]).toEqual([]);
    // Single stations are unchanged.
    expect((await availability(db, DATE, NOW + 6 * MIN))["ps5-sim"]).toEqual([]);
  });

  it("a lapsed couch hold is taken over by a new booking, not doubled up", async () => {
    await heldId({ station: "ps5-couch", hours: [20] });
    await heldId({ station: "ps5-couch", hours: [20], ipKey: "ip-b" });
    const later = NOW + 60 * MIN;
    expect((await hold({ station: "ps5-couch", hours: [20], ipKey: "ip-c" }, later)).ok).toBe(true);
    expect((await hold({ station: "ps5-couch", hours: [20], ipKey: "ip-d" }, later)).ok).toBe(true);
    expect(await hold({ station: "ps5-couch", hours: [20], ipKey: "ip-e" }, later)).toEqual({ ok: false, reason: "taken", hours: [20] });
    expect((await locks()).length).toBe(2);
  });

  it("adminAddBooking confirms at once, blocks the hours and skips emails it cannot send", async () => {
    const a = await adminAddBooking(db, { station: "xbox-sim", date: DATE, hours: [14, 15], name: "Blocked: maintenance", note: "paid cash" }, NOW);
    expect(a.ok).toBe(true);
    const id = a.ok ? a.id : "";
    const v = (await getById(db, id))!;
    expect(v).toMatchObject({
      status: "confirmed", source: "admin", note: "paid cash",
      customer: { name: "Blocked: maintenance", phone: null, email: null },
      emails: { confirmation: { state: "skipped", attempts: 0 }, owner: { state: "skipped", attempts: 0 }, reminder: { state: "skipped", attempts: 0 } },
    });
    expect(await adminAddBooking(db, { station: "xbox-sim", date: DATE, hours: [15], name: "x" }, NOW)).toEqual({ ok: false, reason: "taken", hours: [15] });
    expect(await hold({ station: "xbox-sim", hours: [14] })).toEqual({ ok: false, reason: "taken", hours: [14] });

    const withEmail = await adminAddBooking(db, { station: "ps5-couch", date: DATE, hours: [18], name: "Sana", email: "Sana@Example.com" }, NOW);
    const w = (await getById(db, withEmail.ok ? withEmail.id : ""))!;
    expect(w.customer.email).toBe("sana@example.com");
    expect(w.emails.confirmation.state).toBe("pending");
    expect(w.emails.reminder.state).toBe("pending");
    expect(await dueEmails(db, NOW)).toEqual([{ id: w.id, kind: "confirmation" }]);
  });

  it("adminAddBooking accepts up to 12 hours (online stays at 4) and blocks them all", async () => {
    const hours = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
    const a = await adminAddBooking(db, { station: "xbox-sim", date: DATE, hours, name: "Blocked: private event" }, NOW);
    expect(a.ok).toBe(true);
    expect((await getById(db, a.ok ? a.id : ""))!.hours).toEqual(hours);
    expect(await hold({ station: "xbox-sim", hours: [22] })).toEqual({ ok: false, reason: "taken", hours: [22] });
    expect((await locks()).length).toBe(12);
  });

  it("listDay returns the day's bookings decrypted, by station and start", async () => {
    await confirmedId({ hours: [18] });
    await heldId({ station: "ps5-couch", hours: [12], ipKey: "ip-b" });
    await heldId({ date: "2026-12-17", ipKey: "ip-c" });
    const day = await listDay(db, DATE);
    expect(day.map((b) => [b.station, b.hours[0], b.customer.name])).toEqual([
      ["ps5-couch", 12, CUSTOMER.name], ["ps5-sim", 18, CUSTOMER.name],
    ]);
  });

  it("dueEmails: confirmation and owner until sent or 3 failures; nothing for held bookings", async () => {
    await heldId({ hours: [11] });
    expect(await dueEmails(db, NOW)).toEqual([]);
    const id = await confirmedId({ hours: [18] });
    expect(await dueEmails(db, NOW + 2 * MIN)).toEqual([{ id, kind: "confirmation" }, { id, kind: "owner" }]);
    await markEmail(db, id, "confirmation", "sent");
    for (let i = 0; i < 2; i++) await markEmail(db, id, "owner", "failed");
    expect(await dueEmails(db, NOW + 2 * MIN)).toEqual([{ id, kind: "owner" }]);
    await markEmail(db, id, "owner", "failed");
    expect(await dueEmails(db, NOW + 2 * MIN)).toEqual([]);
    const v = (await getById(db, id))!;
    expect(v.emails.confirmation).toEqual({ state: "sent", attempts: 1 });
    expect(v.emails.owner).toEqual({ state: "failed", attempts: 3 });
  });

  it("dueEmails reminder timing: none at start-16 min, due at start-14 min, none after start", async () => {
    const id = await confirmedId({ hours: [18] });
    for (const k of ["confirmation", "owner"] as const) await markEmail(db, id, k, "sent");
    const start = startOf(DATE, 18);
    expect(await dueEmails(db, start - 46 * MIN)).toEqual([]);
    expect(await dueEmails(db, start - 44 * MIN)).toEqual([{ id, kind: "reminder" }]);
    expect(await dueEmails(db, start - 14 * MIN)).toEqual([{ id, kind: "reminder" }]);
    expect(await dueEmails(db, start + MIN)).toEqual([]);
    await markEmail(db, id, "reminder", "sent");
    expect(await dueEmails(db, start - 14 * MIN)).toEqual([]);
  });

  it("a booking confirmed less than 15 minutes before its start gets no reminder", async () => {
    const start = startOf(DATE, 18);
    // Held at start-15 and confirmed a minute later, at start-14.
    const id = await confirmedId({ hours: [18] }, REF1, start - 15 * MIN);
    expect((await getById(db, id))!.emails.reminder.state).toBe("skipped");
    expect((await dueEmails(db, start - 10 * MIN)).filter((e) => e.kind === "reminder")).toEqual([]);
  });

  it("purgeOld blanks the customer fields of slots older than 180 days and returns screenshot paths", async () => {
    const old = await confirmedId({ date: "2026-06-01", hours: [18] }, REF1, Date.parse("2026-05-31T10:00:00+05:30"));
    const recent = await confirmedId({ date: DATE, hours: [18], ipKey: "ip-b" }, REF2);
    const now = Date.parse("2026-12-15T10:00:00+05:30");
    const shot = { id: old, path: `screens/${old}.webp` };
    expect(await purgeOld(db, now)).toEqual({ purged: 1, screenshots: [shot] });
    const raw = (await db.collection("bookings").findOne({ _id: old as never }))!;
    expect([raw.name, raw.phone, raw.email]).toEqual(["removed", "removed", "removed"]);
    expect(raw.upiRef).toBeUndefined();
    expect(raw.upiRefHash).toMatch(/^[0-9a-f]{64}$/);
    // The path stays until the caller has deleted the blob.
    expect(raw.screenshotPath).toBe(shot.path);
    const v = (await getById(db, old))!;
    expect(v.customer).toEqual({ name: "removed", phone: "removed", email: "removed" });
    expect(v.upiRef).toBeNull();
    expect((await getById(db, recent))!.customer).toEqual(CUSTOMER);
    // A failed blob delete is retried: the next run returns the screenshot again, without re-purging.
    expect(await purgeOld(db, now)).toEqual({ purged: 0, screenshots: [shot] });
    await markScreenshotDeleted(db, old);
    expect((await db.collection("bookings").findOne({ _id: old as never }))!.screenshotPath).toBeNull();
    expect(await purgeOld(db, now)).toEqual({ purged: 0, screenshots: [] });
    expect((await getById(db, recent))!.screenshotPath).toBe(`screens/${recent}.webp`);
  });

  it("hitLimit counts a fixed window per key", async () => {
    const W = 60_000;
    const t0 = Math.floor(NOW / W) * W + 10_000;
    for (let i = 0; i < 3; i++) expect(await hitLimit(db, "k", 3, W, t0)).toEqual({ ok: true, retryAfterS: 0 });
    expect(await hitLimit(db, "k", 3, W, t0)).toEqual({ ok: false, retryAfterS: 50 });
    expect((await hitLimit(db, "other", 3, W, t0)).ok).toBe(true);
    expect((await hitLimit(db, "k", 3, W, t0 + W)).ok).toBe(true);
    const doc = (await db.collection("rateLimits").findOne({ _id: `k:${t0 - 10_000}` as never }))!;
    expect(doc.count).toBe(4);
    expect(doc.expiresAt.getTime()).toBe(t0 - 10_000 + W);
  });

  it("releaseLimit gives back one hit in the same window, so only failures count", async () => {
    const W = 60_000;
    const t0 = Math.floor(NOW / W) * W + 5_000;
    // Ten successes, each released: never limited
    for (let i = 0; i < 10; i++) {
      expect((await hitLimit(db, "pk", 5, W, t0)).ok).toBe(true);
      await releaseLimit(db, "pk", W, t0);
    }
    for (let i = 0; i < 5; i++) expect((await hitLimit(db, "pk", 5, W, t0)).ok).toBe(true);
    expect((await hitLimit(db, "pk", 5, W, t0)).ok).toBe(false);
    // Releasing in a window with no document creates nothing
    await releaseLimit(db, "none", W, t0);
    expect(await db.collection("rateLimits").findOne({ _id: `none:${t0 - 5_000}` as never })).toBeNull();
  });
});
