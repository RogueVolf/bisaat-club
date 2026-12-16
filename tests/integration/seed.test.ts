import { randomBytes } from "node:crypto";
import { SEED } from "../../src/content/seed";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PHASE1_POSES, seedDatabase } from "../../scripts/seed";
import { SiteContentSchema } from "../../src/content/schema";

const uri = process.env.MONGODB_URI_TEST;

describe("PHASE1_POSES", () => {
  it("holds exactly the zone poses shipped in phase 1 (main: src/content/seed.ts)", () => {
    expect(PHASE1_POSES).toEqual({
      door: { cam: [3.45, 4.95], yaw: 30, pitch: -5, at: null },
      ps5: { cam: [4.1, 2.55], yaw: -90, pitch: -12, at: [1.5, 1.0, 2.5] },
      race: { cam: [4.35, 4.5], yaw: 0, pitch: -8, at: [4.3, 1.3, 1.2] },
      games: { cam: [4.5, 4.3], yaw: 62, pitch: -12, at: [6.9, 1.0, 2.9] },
      lib: { cam: [7.7, 3.7], yaw: 52, pitch: -7, at: [9.8, 1.2, 2.7] },
      desk: { cam: [5.9, 2.1], yaw: 179, pitch: 0, at: [5.95, 1.3, 4.7] },
    });
  });
});

describe.skipIf(!uri)("seed (integration)", () => {
  let client: MongoClient;
  const dbName = `bisaat_test_${randomBytes(6).toString("hex")}`;

  beforeAll(async () => {
    client = new MongoClient(uri as string, { serverSelectionTimeoutMS: 2000 });
    await client.connect();
  });
  afterAll(async () => {
    await client.db(dbName).dropDatabase();
    await client.close();
  });

  it("is idempotent", async () => {
    const db = client.db(dbName);
    await seedDatabase(db, { ifEmpty: false });
    const counts = await seedDatabase(db, { ifEmpty: false });
    expect(counts).toEqual({ settings: 1, zones: 7, prices: 7, pages: 10, events: 1 });
    expect(await db.collection("zones").countDocuments()).toBe(7);
  });

  it("--if-empty upgrades a database seeded before openLabel and postalCode existed, keeping edits", async () => {
    const db = client.db(`${dbName}_old`);
    try {
      await seedDatabase(db, { ifEmpty: false });
      // Recreate the pre-openLabel state: old validator (no openLabel, additionalProperties false), old document.
      const { openLabel: _o, ...oldSettings } = SEED.settings;
      const { postalCode: _p, ...oldAddress } = SEED.settings.address;
      const oldDoc = { _id: "site", ...oldSettings, address: oldAddress, hoursText: "Owner edit" };
      await db.command({ collMod: "settings", validator: {}, validationLevel: "off" });
      await db.collection("settings").replaceOne({ _id: "site" as never }, oldDoc);
      await db.collection("zones").updateOne({ _id: "ps5" as never }, { $set: { title: "Owner zone edit" } });

      await seedDatabase(db, { ifEmpty: true });

      const site = await db.collection("settings").findOne({ _id: "site" as never });
      expect(site?.openLabel).toBe(SEED.settings.openLabel);
      expect(site?.address.postalCode).toBe(SEED.settings.address.postalCode);
      expect(site?.hoursText).toBe("Owner edit");
      expect((await db.collection("zones").findOne({ _id: "ps5" as never }))?.title).toBe("Owner zone edit");
      // The current validator is in place again: an empty openLabel is rejected.
      await expect(
        db.collection("settings").updateOne({ _id: "site" as never }, { $set: { openLabel: "" } }),
      ).rejects.toMatchObject({ code: 121 });
      // An owner's own values are never overwritten by the backfill.
      await db.collection("settings").updateOne({ _id: "site" as never }, { $set: { openLabel: "Open now" } });
      await seedDatabase(db, { ifEmpty: true });
      expect((await db.collection("settings").findOne({ _id: "site" as never }))?.openLabel).toBe("Open now");
    } finally {
      await db.dropDatabase();
    }
  });

  it("--if-empty upgrades a phase 1 database: backfills, adds pages, migrates only unedited poses", async () => {
    const db = client.db(`${dbName}_p1`);
    try {
      // Phase 1 shape: no validators, no pages/events collections, old fields only.
      const { paymentMethods: _pm, houseRules: _hr, ...s1 } = SEED.settings;
      const { landmark: _l, ...a1 } = SEED.settings.address;
      void [_pm, _hr, _l];
      await db.createCollection("settings");
      await db.createCollection("zones");
      await db.createCollection("prices");
      await db.collection("settings").insertOne({ _id: "site", ...s1, address: a1 } as never);
      // Phase 1 zones held the phase 1 poses, not today's seed poses.
      const P1 = PHASE1_POSES;
      // Phase 1 had no Bisaat Baithak stop.
      const zoneDocs = SEED.zones.filter((z) => z.id in P1).map((z) => {
        const { pageSlug: _ps, ...rest } = z;
        void _ps;
        return { _id: z.id, ...rest, ...P1[z.id] };
      });
      zoneDocs.find((z) => z._id === "ps5")!.title = "Owner title";
      zoneDocs.find((z) => z._id === "race")!.cam = [9, 9] as [number, number];
      await db.collection("zones").insertMany(zoneDocs as never[]);
      await db.collection("prices").insertMany(SEED.prices.map((p) => ({ _id: p.id, ...p })) as never[]);

      const counts = await seedDatabase(db, { ifEmpty: true });
      // --if-empty leaves the non-empty zones alone (npm run content:update adds the Baithak stop).
      expect(counts).toEqual({ settings: 1, zones: 6, prices: 7, pages: 10, events: 1 });
      expect(await db.collection("pages").countDocuments()).toBe(10);
      expect(await db.collection("events").countDocuments()).toBe(1);

      const site = await db.collection("settings").findOne({ _id: "site" as never });
      expect(site?.paymentMethods).toEqual(SEED.settings.paymentMethods);
      expect(site?.houseRules).toEqual(SEED.settings.houseRules);
      expect(site?.address.landmark).toBe(SEED.settings.address.landmark);

      const zones = await db.collection("zones").find({}).toArray();
      const raw = {
        settings: (({ _id, ...r }) => (void _id, r))(site as unknown as { _id: unknown }),
        zones: zones.map(({ _id, ...r }) => (void _id, r)),
        prices: (await db.collection("prices").find({}).toArray()).map(({ _id, ...r }) => (void _id, r)),
        pages: (await db.collection("pages").find({}).toArray()).map(({ _id, ...r }) => (void _id, r)),
        events: [],
      };
      expect(SiteContentSchema.safeParse(raw).success).toBe(true);

      const byId = (id: string) => zones.find((z) => z._id === (id as never))!;
      expect(byId("ps5").title).toBe("Owner title");
      // Owner-edited cam: all four pose fields kept.
      const race = byId("race");
      expect([race.cam, race.yaw, race.pitch, race.at]).toEqual([[9, 9], P1.race.yaw, P1.race.pitch, P1.race.at]);
      // Unedited zones get the (current) seed poses and pageSlug.
      let moved = 0;
      for (const z of SEED.zones.filter((z) => z.id !== "race" && z.id in P1)) {
        const d = byId(z.id);
        expect([d.cam, d.yaw, d.pitch, d.at]).toEqual([z.cam, z.yaw, z.pitch, z.at]);
        expect(d.pageSlug).toBe(z.pageSlug);
        const p1 = P1[z.id];
        if (JSON.stringify([d.cam, d.yaw, d.pitch, d.at]) !== JSON.stringify([p1.cam, p1.yaw, p1.pitch, p1.at])) moved++;
      }
      // The migration really moved poses: the seed differs from phase 1, so this is not vacuous.
      expect(moved).toBeGreaterThan(0);

      // Owner page edit survives another --if-empty run.
      await db.collection("pages").updateOne({ _id: "visit" as never }, { $set: { heading: "Owner heading" } });
      await seedDatabase(db, { ifEmpty: true });
      expect((await db.collection("pages").findOne({ _id: "visit" as never }))?.heading).toBe("Owner heading");

      // Validators accept good page/event docs and reject an event without endsAt.
      await db.collection("pages").deleteOne({ _id: SEED.pages[0].slug as never });
      await db.collection("pages").insertOne({ _id: SEED.pages[0].slug, ...SEED.pages[0] } as never);
      const ev = {
        _id: "e1", id: "e1", title: "Board game night", description: "Bring friends", price: "Free", published: true,
        startsAt: "2027-01-10T18:00:00+05:30", endsAt: "2027-01-10T21:00:00+05:30",
      };
      await db.collection("events").insertOne(ev as never);
      const { endsAt: _e, ...bad } = ev;
      void _e;
      await expect(db.collection("events").insertOne({ ...bad, _id: "e2", id: "e2" } as never)).rejects.toMatchObject({ code: 121 });
    } finally {
      await db.dropDatabase();
    }
  });

  it("creates the booking collections with their indexes, and slot locks are unique", async () => {
    const db = client.db(`${dbName}_bk`);
    try {
      await seedDatabase(db, { ifEmpty: false });
      const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
      expect(names).toEqual(expect.arrayContaining(["bookings", "slotLocks", "rateLimits"]));
      const idx = async (c: string) => await db.collection(c).indexes();
      const bookings = await idx("bookings");
      for (const key of ["ref", "token", "upiRefHash"]) {
        const i = bookings.find((x) => x.name === `${key}_1`);
        expect(i?.unique, key).toBe(true);
      }
      expect(bookings.find((x) => x.name === "upiRefHash_1")?.partialFilterExpression).toBeDefined();
      expect(bookings.some((x) => x.name === "date_1_station_1")).toBe(true);
      expect(bookings.some((x) => x.name === "status_1_holdExpiresAt_1")).toBe(true);
      expect((await idx("rateLimits")).find((x) => x.name === "expiresAt_1")?.expireAfterSeconds).toBe(0);

      const locks = db.collection("slotLocks");
      await locks.insertOne({ _id: "ps5-sim:2026-12-12:18", bookingId: "b1" } as never);
      await expect(locks.insertOne({ _id: "ps5-sim:2026-12-12:18", bookingId: "b2" } as never)).rejects.toMatchObject({ code: 11000 });
      await expect(locks.insertOne({ _id: "x", bookingId: "b", extra: 1 } as never)).rejects.toMatchObject({ code: 121 });
    } finally {
      await db.dropDatabase();
    }
  });

  it("backfills booking settings and moves the button only from the old WhatsApp values", async () => {
    const db = client.db(`${dbName}_bf`);
    const WA = { bookingUrl: "https://wa.me/919945205694", bookingLabel: "Book on WhatsApp" };
    try {
      await seedDatabase(db, { ifEmpty: false });
      const settings = db.collection("settings");
      const site = () => settings.findOne({ _id: "site" as never });
      const old = async (extra: Record<string, unknown>) => {
        const { booking: _b, ...rest } = SEED.settings;
        void _b;
        await db.command({ collMod: "settings", validator: {}, validationLevel: "off" });
        await settings.replaceOne({ _id: "site" as never }, { _id: "site", ...rest, ...WA, ...extra } as never);
      };

      await old({});
      await seedDatabase(db, { ifEmpty: true });
      expect((await site())?.booking).toEqual(SEED.settings.booking);
      expect((await site())?.bookingUrl).toBe("/book");
      expect((await site())?.bookingLabel).toBe("Book a slot");

      await old({ bookingLabel: "Chat to book" });
      await seedDatabase(db, { ifEmpty: true });
      expect((await site())?.bookingUrl).toBe(WA.bookingUrl);
      expect((await site())?.bookingLabel).toBe("Chat to book");
    } finally {
      await db.dropDatabase();
    }
  });

  it("rejects documents with extra fields (code 121)", async () => {
    const db = client.db(dbName);
    await expect(db.collection("zones").insertOne({ _id: "x", bogus: 1 } as never)).rejects.toMatchObject({ code: 121 });
  });

  it("rejects bad edits at write time (code 121) and accepts good ones", async () => {
    const db = client.db(dbName);
    await seedDatabase(db, { ifEmpty: false });
    const settings = db.collection("settings");
    const bad: Record<string, unknown>[] = [
      { openingAt: "next friday" },
      { bookingUrl: "javascript:alert(1)" },
      { bookingUrl: "//evil.com" },
      { bookingUrl: "/\\evil.com" },
      { bookingUrl: "/ok\n" },
      { mapsUrl: "http://maps.example.com" },
      { whatsapp: "9945205694" },
      { instagram: "@bisaat" },
      { bookingLabel: "" },
      { openLabel: "" },
      { "hours.opens": "9am" },
      { "hours.closes": "25:00" },
    ];
    for (const set of bad) {
      await expect(settings.updateOne({ _id: "site" as never }, { $set: set }), JSON.stringify(set)).rejects.toMatchObject({ code: 121 });
    }
    await expect(db.collection("zones").updateOne({ _id: "ps5" as never }, { $set: { id: "PS5" } })).rejects.toMatchObject({ code: 121 });
    await expect(db.collection("prices").updateOne({ _id: SEED.prices[0].id as never }, { $set: { id: "" } })).rejects.toMatchObject({ code: 121 });

    const ok = await db.collection("zones").updateOne({ _id: "ps5" as never }, { $set: { title: "Edited title" } });
    expect(ok.modifiedCount).toBe(1);
    await settings.updateOne({ _id: "site" as never }, { $set: { bookingUrl: "https://wa.me/919945205694?text=hi" } });
    await settings.updateOne({ _id: "site" as never }, { $set: { bookingUrl: "/book" } });
  });
});
