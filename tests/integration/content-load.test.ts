import { randomBytes } from "node:crypto";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { SEED } from "../../src/content/seed";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/server/db/client", () => ({ getReadDb: async () => state.db }));

import { loadSiteContentFromDb } from "../../src/server/content/repository";

const uri = process.env.MONGODB_URI_TEST;

describe.skipIf(!uri)("loading content from the database (integration)", () => {
  let client: MongoClient;
  let db: Db;
  const dbName = `bisaat_test_${randomBytes(6).toString("hex")}`;

  beforeAll(async () => {
    client = new MongoClient(uri as string, { serverSelectionTimeoutMS: 2000 });
    await client.connect();
    db = client.db(dbName);
    state.db = db;
  });
  afterAll(async () => {
    await db.dropDatabase();
    await client.close();
  });

  it("a pre-phase-3 settings document (no booking, WhatsApp button, owner edits) still loads from the database", async () => {
    await seedDatabase(db, { ifEmpty: false });
    await db.collection("settings").updateOne({ _id: "site" as never }, {
      $unset: { booking: "" },
      $set: {
        bookingUrl: "https://wa.me/919945205694",
        bookingLabel: "Book on WhatsApp",
        businessProfileUrl: "https://business.google.com/n/owner-edit",
        geo: { latitude: 12.99, longitude: 77.62 },
      },
    });
    const site = await db.collection("settings").findOne({ _id: "site" as never });
    expect(site).not.toHaveProperty("booking");

    const content = await loadSiteContentFromDb();
    expect(content.settings.bookingUrl).toBe("https://wa.me/919945205694");
    expect(content.settings.businessProfileUrl).toBe("https://business.google.com/n/owner-edit");
    expect(content.settings.geo).toEqual({ latitude: 12.99, longitude: 77.62 });
    expect(content.settings.booking).toEqual(SEED.settings.booking);
  });
});
