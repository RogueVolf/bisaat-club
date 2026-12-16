import "server-only";
import { ObjectId, type Db } from "mongodb";
import { COLLECTIONS } from "@/server/db/validators";

/** One Food & Drinks item, as the admin and the public page see it. */
export type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: string;
  available: boolean;
  order: number;
};

type MenuDoc = {
  _id: ObjectId;
  name: string;
  category: string;
  price: string;
  available: boolean;
  order: number;
  updatedAt: Date;
};

const view = (d: MenuDoc): MenuItem => ({
  id: d._id.toHexString(),
  name: d.name,
  category: d.category,
  price: d.price,
  available: d.available,
  order: d.order,
});

/** The fields the owner can set; order defaults to the end of the list. */
export type MenuInput = { name: string; category: string; price: string; available: boolean };

const collection = (db: Db) => db.collection<MenuDoc>(COLLECTIONS.menu);

/** Every item, ordered as the owner arranged them: the admin list. */
export async function listMenu(db: Db): Promise<MenuItem[]> {
  const docs = await collection(db).find({}).sort({ order: 1, _id: 1 }).toArray();
  return docs.map(view);
}

/** Only the items marked available, in order: the public /food page. */
export async function listAvailableMenu(db: Db): Promise<MenuItem[]> {
  const docs = await collection(db).find({ available: true }).sort({ order: 1, _id: 1 }).toArray();
  return docs.map(view);
}

/** Adds an item at the end of the list. Returns its id. */
export async function addMenuItem(db: Db, input: MenuInput, now: number): Promise<string> {
  const last = await collection(db).find({}).sort({ order: -1 }).limit(1).next();
  const order = last ? last.order + 1 : 0;
  const _id = new ObjectId();
  await collection(db).insertOne({ _id, ...input, order, updatedAt: new Date(now) });
  return _id.toHexString();
}

/** Updates one item's fields. False when the id is not a valid ObjectId or no item has it. */
export async function updateMenuItem(db: Db, id: string, patch: Partial<MenuInput>, now: number): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const r = await collection(db).updateOne({ _id: new ObjectId(id) }, { $set: { ...patch, updatedAt: new Date(now) } });
  return r.matchedCount > 0;
}

/** Removes one item. False when the id is not a valid ObjectId or no item has it. */
export async function removeMenuItem(db: Db, id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const r = await collection(db).deleteOne({ _id: new ObjectId(id) });
  return r.deletedCount > 0;
}
