import { randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { updateContent } from "../../scripts/update-content";
import { SEED } from "../../src/content/seed";

const uri = process.env.MONGODB_URI_TEST;

describe.skipIf(!uri)("update-content (integration)", () => {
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

  it("brings an older database up to the seed and keeps the owner's booking and profile settings", async () => {
    const db = client.db(dbName);
    await seedDatabase(db, { ifEmpty: false });
    // An older live database: separate rig prices, old address and hours, owner-only fields set.
    await db.collection("prices").deleteOne({ _id: "sim-rig" as never });
    await db.collection("prices").insertMany([
      { _id: "ps5-sim" as never, id: "ps5-sim", item: "PS5 sim rig", weekdayRate: 500, weekendRate: 650, unit: "hour", note: "", order: 1 },
      { _id: "xbox-sim" as never, id: "xbox-sim", item: "Xbox sim rig", weekdayRate: 400, weekendRate: 550, unit: "hour", note: "", order: 2 },
    ]);
    await db.collection("pages").deleteOne({ _id: "baithak" as never });
    await db.collection("settings").updateOne(
      { _id: "site" as never },
      {
        $set: {
          hoursText: "9 AM to 11 PM", "hours.opens": "09:00", "address.line1": "5th Floor, Gold Mani Business Centre",
          businessProfileUrl: "https://www.google.com/search?kgmid=/g/11p30rx5rr", upiId: "bisaat@upi",
        },
      },
    );

    const first = await updateContent(db);
    expect(first).toEqual({ zones: SEED.zones.length, prices: SEED.prices.length, pages: SEED.pages.length, events: SEED.events.length, removedPrices: 2 });
    const again = await updateContent(db);
    expect(again.removedPrices).toBe(0);

    const s = (await db.collection("settings").findOne({ _id: "site" as never }))!;
    expect(s.hoursText).toBe("11 AM to 11 PM");
    expect(s.hours.opens).toBe("11:00");
    expect(s.address).toEqual(SEED.settings.address);
    expect(s.mapsUrl).toBe("https://maps.app.goo.gl/CsqWQugs4k1pboaD9");
    expect(s.geo).toEqual({ latitude: 12.9954352, longitude: 77.6142372 });
    expect(s.businessProfileUrl).toBe("https://www.google.com/search?kgmid=/g/11p30rx5rr");
    expect(s.upiId).toBe("bisaat@upi");
    expect(s.booking).toEqual(SEED.settings.booking);

    const priceIds = (await db.collection("prices").find({}).toArray()).map((p) => p._id).sort();
    expect(priceIds).toEqual(SEED.prices.map((p) => p.id).sort());
    expect(await db.collection("pages").findOne({ _id: "baithak" as never })).toMatchObject({ heading: "Bisaat Baithak" });
    expect(await db.collection("zones").findOne({ _id: "baithak" as never })).toMatchObject({ order: 4, pageSlug: "baithak" });
    expect(await db.collection("events").countDocuments()).toBe(SEED.events.length);
  });

  it("refuses a database with no settings document", async () => {
    const empty = client.db(`${dbName}_empty`);
    try {
      await expect(updateContent(empty)).rejects.toThrow("no settings document");
    } finally {
      await empty.dropDatabase();
    }
  });
});
