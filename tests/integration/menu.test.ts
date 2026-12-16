import { randomBytes } from "node:crypto";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { addMenuItem, listAvailableMenu, listMenu, removeMenuItem, updateMenuItem } from "../../src/server/menu/repository";

const uri = process.env.MONGODB_URI_TEST;
const NOW = Date.parse("2026-12-16T10:00:00+05:30");

describe.skipIf(!uri)("menu repository (integration)", () => {
  let client: MongoClient;
  let db: Db;
  const dbName = `bisaat_test_${randomBytes(6).toString("hex")}`;

  beforeAll(async () => {
    client = new MongoClient(uri as string, { serverSelectionTimeoutMS: 2000 });
    await client.connect();
    db = client.db(dbName);
    // Creates the `menu` collection with its validator.
    await seedDatabase(db, { ifEmpty: false });
  });
  afterAll(async () => {
    await db.dropDatabase();
    await client.close();
  });
  beforeEach(async () => {
    await db.collection("menu").deleteMany({});
  });

  it("adds items at the end of the list and lists them in order", async () => {
    const a = await addMenuItem(db, { name: "Filter coffee", category: "Coffee", price: "₹60", available: true }, NOW);
    const b = await addMenuItem(db, { name: "Masala chai", category: "Tea", price: "₹40", available: true }, NOW + 1);
    const items = await listMenu(db);
    expect(items.map((i) => i.id)).toEqual([a, b]);
    expect(items.map((i) => i.order)).toEqual([0, 1]);
    expect(items[0]).toMatchObject({ name: "Filter coffee", category: "Coffee", price: "₹60", available: true });
  });

  it("listAvailableMenu hides items marked unavailable", async () => {
    await addMenuItem(db, { name: "Cold brew", category: "Coffee", price: "₹90", available: true }, NOW);
    const hidden = await addMenuItem(db, { name: "Sold out drink", category: "Coffee", price: "₹90", available: false }, NOW + 1);
    const available = await listAvailableMenu(db);
    expect(available.map((i) => i.name)).toEqual(["Cold brew"]);
    expect(available.find((i) => i.id === hidden)).toBeUndefined();
  });

  it("updates fields and reports a missing or invalid id", async () => {
    const id = await addMenuItem(db, { name: "Samosa", category: "Snacks", price: "₹30", available: true }, NOW);
    expect(await updateMenuItem(db, id, { price: "₹35", available: false }, NOW + 1)).toBe(true);
    const [item] = await listMenu(db);
    expect(item).toMatchObject({ price: "₹35", available: false });
    expect(await updateMenuItem(db, "65a1b2c3d4e5f60718293a4b", { price: "₹1" }, NOW)).toBe(false);
    expect(await updateMenuItem(db, "not-an-id", { price: "₹1" }, NOW)).toBe(false);
  });

  it("removes an item and reports a missing or invalid id", async () => {
    const id = await addMenuItem(db, { name: "Cookie", category: "Snacks", price: "₹20", available: true }, NOW);
    expect(await removeMenuItem(db, id)).toBe(true);
    expect(await listMenu(db)).toHaveLength(0);
    expect(await removeMenuItem(db, id)).toBe(false);
    expect(await removeMenuItem(db, "not-an-id")).toBe(false);
  });

  it("the collection validator rejects a document missing a required field", async () => {
    await expect(db.collection("menu").insertOne({ name: "No fields" } as never)).rejects.toThrow();
  });
});
