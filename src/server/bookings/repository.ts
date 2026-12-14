import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { STATION_IDS, type StationId } from "@/content/schema";
import { unitLockIds, unitsOf } from "@/booking/rules";
import { decryptField, encryptField, isEncrypted } from "@/server/crypto/field-encryption";
import { COLLECTIONS } from "@/server/db/validators";
import { newRef, newToken, upiRefHash } from "./crypto";

/**
 * Bookings and slot locks. Every function takes its Db, so the routes pass getBookingsDb() and the tests pass
 * a throwaway database.
 *
 * Double booking is prevented by `slotLocks`: one document per station-hour-unit, `_id` `<station>:<date>:<hour>` for
 * the first unit and `<station>:<date>:<hour>:<n>` for unit n (see unitLockIds; the PS5 couch station has two).
 * A hold's locks carry `expiresAt` and are live while `expiresAt > now`; a confirmed booking's locks have no
 * `expiresAt` and can never be taken over. Locks are taken in hour order and a failure releases what was
 * taken, so of any set of competing requests the one that wins the contested hour always completes.
 *
 * Name, phone, email and the UPI transaction ID are field-encrypted with the context `bookings.<field>:<id>`.
 * The validator only accepts ciphertext (or "removed" after purging) in those fields.
 */

export type Customer = { name: string; phone: string; email: string };
export type BookingStatus = "held" | "confirmed" | "reversed" | "expired";
export type BookingFlag = "typed-ref" | "amount-not-seen" | "late-payment" | "no-screenshot";
export type EmailKind = "confirmation" | "owner" | "reminder";
export type EmailState = "pending" | "sending" | "sent" | "failed" | "skipped";
type EmailStatus = { state: EmailState; attempts: number; claimedAt?: Date };

export type BookingView = {
  id: string;
  ref: string;
  station: StationId;
  date: string;
  hours: number[];
  amount: number;
  status: BookingStatus;
  source: "online" | "admin";
  customer: { name: string; phone: string | null; email: string | null };
  upiRef: string | null;
  upiRefSource: "ocr" | "typed" | null;
  screenshotPath: string | null;
  flags: BookingFlag[];
  note: string | null;
  emails: Record<EmailKind, EmailStatus>;
  createdAt: Date;
  holdExpiresAt: Date | null;
  confirmedAt: Date | null;
  reversedAt: Date | null;
  reverseReason: string | null;
};

type BookingDoc = {
  _id: string;
  ref: string;
  token: string;
  station: StationId;
  date: string;
  hours: number[];
  /** Start of the first hour, for reminder and retention queries. */
  startsAt: Date;
  amount: number;
  status: BookingStatus;
  source: "online" | "admin";
  name: string;
  phone?: string;
  email?: string;
  note?: string;
  /** HMAC of the client IP, for the live-hold limit. Online bookings only. */
  ipKey?: string;
  upiRef?: string;
  upiRefHash?: string;
  upiRefSource?: "ocr" | "typed";
  /** HMAC of the ID read by OCR, so a client cannot claim "ocr" for an ID it typed. */
  ocrRefHash?: string;
  /** Absent until a screenshot arrives; null when a valid image arrived but storing it failed. */
  screenshotPath?: string | null;
  flags: BookingFlag[];
  emails: Record<EmailKind, EmailStatus>;
  createdAt: Date;
  holdExpiresAt: Date | null;
  confirmedAt: Date | null;
  reversedAt: Date | null;
  reverseReason?: string;
};

type LockDoc = { _id: string; bookingId: string; expiresAt?: Date };

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const HOLD_MINUTES = 10;
const REMINDER_LEAD = 15 * MIN;
// The scheduled job runs every 15 minutes with up to 15 minutes of jitter (Vercel Hobby), so two runs can be up
// to 30 minutes apart. A 45-minute window always holds a run: the reminder lands 15 to 45 minutes before.
const REMINDER_WINDOW = 45 * MIN;
const MAX_LIVE_HOLDS_PER_IP = 5;
const MAX_EMAIL_ATTEMPTS = 3;
/** A `sending` claim older than this was abandoned (crash or hung send) and may be taken again. */
const STALE_CLAIM = 3 * MIN;
const RETENTION = 180 * DAY;
const REMOVED = "removed";
type PersonalField = "name" | "phone" | "email" | "upiRef";

const bookingsCol = (db: Db) => db.collection<BookingDoc>(COLLECTIONS.bookings);
const locksCol = (db: Db) => db.collection<LockDoc>(COLLECTIONS.slotLocks);

const isDuplicate = (e: unknown) => (e as { code?: number })?.code === 11000;
const duplicateOf = (e: unknown, field: string) =>
  isDuplicate(e) && Object.keys((e as { keyPattern?: object }).keyPattern ?? {}).includes(field);

const enc = (id: string, field: PersonalField, value: string) => encryptField(value, `bookings.${field}:${id}`);

function dec(doc: BookingDoc, field: PersonalField): string | null {
  const v = doc[field];
  if (v == null) return null;
  return isEncrypted(v) ? decryptField(v, `bookings.${field}:${doc._id}`) : v;
}

const sortedHours = (hours: number[]) => [...hours].sort((a, b) => a - b);

function startOf(date: string, hour: number): Date {
  return new Date(`${date}T${String(hour).padStart(2, "0")}:00:00+05:30`);
}

const emailStatus = (state: EmailState): EmailStatus => ({ state, attempts: 0 });

/** A booking confirmed with less than the reminder lead left gets no reminder. */
const reminderFor = (startsAt: Date, now: number, canEmail = true): EmailStatus =>
  emailStatus(canEmail && startsAt.getTime() - now >= REMINDER_LEAD ? "pending" : "skipped");

function toView(doc: BookingDoc): BookingView {
  return {
    id: doc._id,
    ref: doc.ref,
    station: doc.station,
    date: doc.date,
    hours: doc.hours,
    amount: doc.amount,
    status: doc.status,
    source: doc.source,
    customer: { name: dec(doc, "name") ?? "", phone: dec(doc, "phone"), email: dec(doc, "email") },
    upiRef: dec(doc, "upiRef"),
    upiRefSource: doc.upiRefSource ?? null,
    screenshotPath: doc.screenshotPath ?? null,
    flags: doc.flags,
    note: doc.note ?? null,
    emails: doc.emails,
    createdAt: doc.createdAt,
    holdExpiresAt: doc.holdExpiresAt,
    confirmedAt: doc.confirmedAt,
    reversedAt: doc.reversedAt,
    reverseReason: doc.reverseReason ?? null,
  };
}

/** Live lock: confirmed (no expiry) or a hold that has not lapsed. */
const isLive = (l: LockDoc, now: number) => !l.expiresAt || l.expiresAt.getTime() > now;

/** Test seam: runs between a duplicate insert and the takeover attempt, to simulate a lock vanishing there. */
export const lockTestHooks: { beforeTakeover?: (lockId: string) => Promise<void> } = {};

const TAKE_ATTEMPTS = 3;

/**
 * Takes one lock per hour for `bookingId`, with `expiresAt` for a hold or none for a confirmed booking. `slots`
 * holds each hour's unit lock ids. If the booking already has one of an hour's units it keeps that one (so a
 * confirm never takes a second unit); otherwise it takes the first unit that is free or a lapsed hold (replaced
 * atomically). A lock deleted between the insert and the replace (by expireHolds or a reverse) is simply inserted
 * again. On the first hour with every unit held live by others it releases what it took and returns that hour's
 * index; null means every hour was taken.
 */
async function acquireLocks(db: Db, bookingId: string, slots: string[][], expiresAt: Date | null, now: number): Promise<number | null> {
  const col = locksCol(db);
  const body = expiresAt ? { bookingId, expiresAt } : { bookingId };
  const taken: string[] = [];
  const release = () => col.deleteMany({ _id: { $in: taken }, bookingId });
  const takeOne = async (_id: string): Promise<boolean> => {
    for (let attempt = 0; attempt < TAKE_ATTEMPTS; attempt++) {
      try {
        await col.insertOne({ _id, ...body });
        return true;
      } catch (e) {
        if (!isDuplicate(e)) throw e;
      }
      await lockTestHooks.beforeTakeover?.(_id);
      const replaced = await col.findOneAndReplace(
        { _id, $or: [{ bookingId }, { expiresAt: { $lte: new Date(now) } }] },
        body,
      );
      if (replaced) return true;
      // Either another booking holds it live, or it was deleted since the insert: look before retrying.
      const current = await col.findOne({ _id });
      if (current && current.bookingId !== bookingId && isLive(current, now)) return false;
    }
    return false;
  };
  const takeSlot = async (units: string[]): Promise<string | null> => {
    const mine = await col.findOneAndReplace({ _id: { $in: units }, bookingId }, body);
    if (mine) return mine._id;
    for (const _id of units) if (await takeOne(_id)) return _id;
    return null;
  };
  for (const [i, units] of slots.entries()) {
    try {
      const got = await takeSlot(units);
      if (got === null) {
        await release();
        return i;
      }
      taken.push(got);
    } catch (e) {
      await release();
      throw e;
    }
  }
  return null;
}

/** Live locks per hour of a station's day, keyed by hour. */
function liveCounts(locks: LockDoc[], now: number, exceptBooking?: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const l of locks) {
    if (!isLive(l, now) || l.bookingId === exceptBooking) continue;
    const [station, , hour] = l._id.split(":");
    const key = `${station}:${hour}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Hours among `hours` live-locked by another booking. */
async function takenHours(db: Db, bookingId: string, station: StationId, date: string, hours: number[], now: number) {
  const ids = hours.flatMap((h) => unitLockIds(station, date, h));
  const counts = liveCounts(await locksCol(db).find({ _id: { $in: ids } }).toArray(), now, bookingId);
  return hours.filter((h) => (counts.get(`${station}:${h}`) ?? 0) >= unitsOf(station));
}

/** Inserts a new booking, drawing a fresh ref and token if either collides. */
async function insertBooking(db: Db, build: () => BookingDoc): Promise<BookingDoc> {
  for (let attempt = 0; ; attempt++) {
    const doc = build();
    try {
      await bookingsCol(db).insertOne(doc);
      return doc;
    } catch (e) {
      if (attempt >= 5 || !(duplicateOf(e, "ref") || duplicateOf(e, "token"))) throw e;
    }
  }
}

type Taken = { ok: false; reason: "taken"; hours: number[] };

/** Locks the hours, then inserts the booking; releases the locks if the insert fails. */
async function createWithLocks(
  db: Db,
  slot: { station: StationId; date: string; hours: number[] },
  expiresAt: Date | null,
  now: number,
  build: (id: string, hours: number[]) => Omit<BookingDoc, "_id" | "ref" | "token">,
): Promise<{ ok: true; doc: BookingDoc } | Taken> {
  const id = new ObjectId().toHexString();
  const hours = sortedHours(slot.hours);
  const slots = hours.map((h) => unitLockIds(slot.station, slot.date, h));
  const conflict = await acquireLocks(db, id, slots, expiresAt, now);
  if (conflict !== null) {
    // The hour that failed, plus any other requested hour fully live-locked by others.
    const failed = hours[conflict];
    const others = await takenHours(db, id, slot.station, slot.date, hours, now);
    return { ok: false, reason: "taken", hours: sortedHours([...new Set([failed, ...others])]) };
  }
  try {
    const doc = await insertBooking(db, () => ({ _id: id, ref: newRef(), token: newToken(), ...build(id, hours) }));
    return { ok: true, doc };
  } catch (e) {
    await locksCol(db).deleteMany({ bookingId: id });
    throw e;
  }
}

export async function availability(db: Db, date: string, now: number): Promise<Record<StationId, number[]>> {
  const out = Object.fromEntries(STATION_IDS.map((s) => [s, [] as number[]])) as Record<StationId, number[]>;
  const ids = STATION_IDS.flatMap((s) => Array.from({ length: 24 }, (_, h) => unitLockIds(s, date, h)).flat());
  const counts = liveCounts(await locksCol(db).find({ _id: { $in: ids } }).toArray(), now);
  for (const s of STATION_IDS) {
    for (let h = 0; h < 24; h++) if ((counts.get(`${s}:${h}`) ?? 0) >= unitsOf(s)) out[s].push(h);
  }
  for (const s of STATION_IDS) out[s].sort((a, b) => a - b);
  return out;
}

export async function holdBooking(
  db: Db,
  input: { station: StationId; date: string; hours: number[]; amount: number; customer: Customer; ipKey: string; holdMinutes?: number },
  now: number,
): Promise<{ ok: true; id: string; ref: string; holdExpiresAt: Date } | Taken | { ok: false; reason: "too-many-holds" }> {
  const live = await bookingsCol(db).countDocuments(
    { status: "held", holdExpiresAt: { $gt: new Date(now) }, ipKey: input.ipKey },
    { limit: MAX_LIVE_HOLDS_PER_IP },
  );
  if (live >= MAX_LIVE_HOLDS_PER_IP) return { ok: false, reason: "too-many-holds" };

  const holdExpiresAt = new Date(now + (input.holdMinutes ?? HOLD_MINUTES) * MIN);
  const { customer } = input;
  const r = await createWithLocks(db, input, holdExpiresAt, now, (id, hours) => ({
    station: input.station,
    date: input.date,
    hours,
    startsAt: startOf(input.date, hours[0]),
    amount: input.amount,
    status: "held",
    source: "online",
    name: enc(id, "name", customer.name.trim()),
    phone: enc(id, "phone", customer.phone),
    email: enc(id, "email", customer.email.trim().toLowerCase()),
    ipKey: input.ipKey,
    flags: [],
    emails: { confirmation: emailStatus("pending"), owner: emailStatus("pending"), reminder: emailStatus("pending") },
    createdAt: new Date(now),
    holdExpiresAt,
    confirmedAt: null,
    reversedAt: null,
  }));
  if (!r.ok) return r;
  return { ok: true, id: r.doc._id, ref: r.doc.ref, holdExpiresAt };
}

const OPEN: Filter<BookingDoc> = { status: { $in: ["held", "expired"] }, flags: { $ne: "late-payment" } };

/**
 * Records the screenshot. `path` null means a valid image arrived but storing it failed: the booking may still
 * confirm, flagged `no-screenshot`. A later upload replaces the earlier one and its flags.
 */
export async function attachScreenshot(
  db: Db,
  id: string,
  path: string | null,
  ocr: { ref: string | null; amountSeen: boolean },
): Promise<void> {
  const doc = await bookingsCol(db).findOne({ _id: id, ...OPEN });
  if (!doc) return;
  const flags: BookingFlag[] = doc.flags.filter((f) => f !== "no-screenshot" && f !== "amount-not-seen");
  if (path === null) flags.push("no-screenshot");
  if (!ocr.amountSeen) flags.push("amount-not-seen");
  await bookingsCol(db).updateOne(
    { _id: id, ...OPEN },
    ocr.ref
      ? { $set: { screenshotPath: path, flags, ocrRefHash: upiRefHash(ocr.ref) } }
      : { $set: { screenshotPath: path, flags }, $unset: { ocrRefHash: "" } },
  );
}

const withFlags = (flags: BookingFlag[], ...add: (BookingFlag | false)[]) =>
  [...new Set([...flags, ...add.filter((f): f is BookingFlag => Boolean(f))])];

export async function confirmBooking(
  db: Db,
  id: string,
  upiRef: string,
  source: "ocr" | "typed",
  now: number,
): Promise<
  | { ok: true; token: string }
  | { ok: false; reason: "duplicate-ref" | "not-found" | "already" | "no-screenshot" }
  | { ok: false; reason: "taken-late" }
> {
  const col = bookingsCol(db);
  const doc = await col.findOne({ _id: id });
  if (!doc) return { ok: false, reason: "not-found" };
  if (doc.status === "confirmed" || doc.status === "reversed") return { ok: false, reason: "already" };
  if (doc.flags.includes("late-payment")) return { ok: false, reason: "taken-late" };
  if (doc.screenshotPath === undefined) return { ok: false, reason: "no-screenshot" };

  const hash = upiRefHash(upiRef);
  if (await col.findOne({ upiRefHash: hash, _id: { $ne: id } }, { projection: { _id: 1 } })) {
    return { ok: false, reason: "duplicate-ref" };
  }
  const refSource: "ocr" | "typed" = source === "ocr" && doc.ocrRefHash === hash ? "ocr" : "typed";
  const late = !doc.holdExpiresAt || doc.holdExpiresAt.getTime() <= now;
  const refFields = { upiRef: enc(id, "upiRef", upiRef), upiRefHash: hash, upiRefSource: refSource };
  const flags = withFlags(doc.flags, refSource === "typed" && "typed-ref", late && "late-payment");
  const slots = doc.hours.map((h) => unitLockIds(doc.station, doc.date, h));

  if ((await acquireLocks(db, id, slots, null, now)) !== null) {
    // Paid after the hold lapsed, and the hours are someone else's now: the owner refunds. The ref is kept,
    // so it stays used and the owner's email can show it.
    await locksCol(db).deleteMany({ bookingId: id });
    try {
      await col.updateOne({ _id: id, ...OPEN }, { $set: { status: "expired", flags, ...refFields } });
    } catch (e) {
      if (duplicateOf(e, "upiRefHash")) return { ok: false, reason: "duplicate-ref" };
      throw e;
    }
    return { ok: false, reason: "taken-late" };
  }

  const token = newToken();
  let matched: number;
  try {
    const r = await col.updateOne(
      { _id: id, ...OPEN },
      {
        $set: {
          status: "confirmed", token, confirmedAt: new Date(now), flags, ...refFields,
          "emails.reminder": reminderFor(doc.startsAt, now),
        },
      },
    );
    matched = r.matchedCount;
  } catch (e) {
    // Put the locks back as the hold had them (already lapsed, so free, if the hold had lapsed).
    await locksCol(db).updateMany({ bookingId: id }, { $set: { expiresAt: doc.holdExpiresAt ?? new Date(now) } });
    if (duplicateOf(e, "upiRefHash")) return { ok: false, reason: "duplicate-ref" };
    throw e;
  }
  if (matched === 0) {
    // Raced with a reverse or another confirm. Keep the locks only if the booking did end up confirmed.
    const current = await col.findOne({ _id: id }, { projection: { status: 1 } });
    if (current?.status !== "confirmed") await locksCol(db).deleteMany({ bookingId: id });
    return { ok: false, reason: "already" };
  }
  return { ok: true, token };
}

export async function adminAddBooking(
  db: Db,
  input: { station: StationId; date: string; hours: number[]; name: string; phone?: string; email?: string; note?: string; amount?: number },
  now: number,
): Promise<{ ok: true; id: string } | Taken> {
  const phone = input.phone?.trim() || undefined;
  const email = input.email?.trim().toLowerCase() || undefined;
  const note = input.note?.trim() || undefined;
  const r = await createWithLocks(db, input, null, now, (id, hours) => {
    const startsAt = startOf(input.date, hours[0]);
    return {
      station: input.station,
      date: input.date,
      hours,
      startsAt,
      amount: input.amount ?? 0,
      status: "confirmed",
      source: "admin",
      name: enc(id, "name", input.name.trim()),
      ...(phone ? { phone: enc(id, "phone", phone) } : {}),
      ...(email ? { email: enc(id, "email", email) } : {}),
      ...(note ? { note } : {}),
      flags: [],
      // The owner added it, so no owner email; the customer is emailed only if an address was given.
      emails: {
        confirmation: emailStatus(email ? "pending" : "skipped"),
        owner: emailStatus("skipped"),
        reminder: reminderFor(startsAt, now, Boolean(email)),
      },
      createdAt: new Date(now),
      holdExpiresAt: null,
      confirmedAt: new Date(now),
      reversedAt: null,
    };
  });
  return r.ok ? { ok: true, id: r.doc._id } : r;
}

/** Held or confirmed only. The booking is kept as `reversed`; its hours are freed and it gets no reminder. */
export async function reverseBooking(db: Db, id: string, reason: string | undefined, now: number): Promise<{ ok: boolean }> {
  const r = await bookingsCol(db).updateOne(
    { _id: id, status: { $in: ["held", "confirmed"] } },
    {
      $set: {
        status: "reversed", reversedAt: new Date(now), "emails.reminder.state": "skipped",
        ...(reason?.trim() ? { reverseReason: reason.trim() } : {}),
      },
    },
  );
  if (r.matchedCount === 0) return { ok: false };
  await locksCol(db).deleteMany({ bookingId: id });
  return { ok: true };
}

export async function listDay(db: Db, date: string): Promise<BookingView[]> {
  const docs = await bookingsCol(db).find({ date }).sort({ station: 1, startsAt: 1, createdAt: 1 }).toArray();
  return docs.map(toView);
}

export async function getById(db: Db, id: string): Promise<BookingView | null> {
  const doc = await bookingsCol(db).findOne({ _id: id });
  return doc ? toView(doc) : null;
}

/** The confirmation-page token, for the customer's email link. Server-side only; never part of BookingView. */
export async function getToken(db: Db, id: string): Promise<string | null> {
  const doc = await bookingsCol(db).findOne({ _id: id }, { projection: { token: 1 } });
  return doc?.token ?? null;
}

/** The confirmation page's view: the slot and the customer's first name only. */
export async function getByToken(
  db: Db,
  token: string,
): Promise<{ ref: string; station: StationId; date: string; hours: number[]; amount: number; firstName: string } | null> {
  const doc = await bookingsCol(db).findOne({ token, status: "confirmed" });
  if (!doc) return null;
  const firstName = (dec(doc, "name") ?? "").trim().split(/\s+/)[0] ?? "";
  return { ref: doc.ref, station: doc.station, date: doc.date, hours: doc.hours, amount: doc.amount, firstName };
}

/** Marks lapsed holds `expired` and deletes lapsed hold locks. Idempotent. */
export async function expireHolds(db: Db, now: number): Promise<number> {
  const at = new Date(now);
  const r = await bookingsCol(db).updateMany({ status: "held", holdExpiresAt: { $lte: at } }, { $set: { status: "expired" } });
  await locksCol(db).deleteMany({ expiresAt: { $lte: at } });
  return r.modifiedCount;
}

const retryable = (kind: EmailKind, now: number): Filter<BookingDoc> => ({
  $or: [
    { [`emails.${kind}.state`]: "pending" },
    { [`emails.${kind}.state`]: "failed", [`emails.${kind}.attempts`]: { $lt: MAX_EMAIL_ATTEMPTS } },
    {
      [`emails.${kind}.state`]: "sending",
      [`emails.${kind}.claimedAt`]: { $lte: new Date(now - STALE_CLAIM) },
      [`emails.${kind}.attempts`]: { $lt: MAX_EMAIL_ATTEMPTS },
    },
  ],
});

/**
 * Claims an email for sending: a compare-and-set to `sending`, so of any concurrent senders only one wins.
 * A fresh `sending` claim blocks everyone; a stale one (abandoned) can be taken, which counts as an attempt.
 */
export async function claimEmail(db: Db, id: string, kind: EmailKind, now: number): Promise<boolean> {
  const col = bookingsCol(db);
  const s = `emails.${kind}.state`;
  const a = `emails.${kind}.attempts`;
  const fresh = await col.updateOne(
    { _id: id, $or: [{ [s]: "pending" }, { [s]: "failed", [a]: { $lt: MAX_EMAIL_ATTEMPTS } }] },
    { $set: { [s]: "sending", [`emails.${kind}.claimedAt`]: new Date(now) } },
  );
  if (fresh.modifiedCount === 1) return true;
  const stale = await col.updateOne(
    { _id: id, [s]: "sending", [`emails.${kind}.claimedAt`]: { $lte: new Date(now - STALE_CLAIM) }, [a]: { $lt: MAX_EMAIL_ATTEMPTS } },
    { $set: { [`emails.${kind}.claimedAt`]: new Date(now) }, $inc: { [a]: 1 } },
  );
  return stale.modifiedCount === 1;
}

/**
 * Emails to send now. Confirmation: confirmed bookings. Owner: confirmed bookings, and late payments whose
 * hours were gone (the owner refunds). Reminder: confirmed bookings starting within the next 15 minutes.
 */
export async function dueEmails(db: Db, now: number): Promise<{ id: string; kind: EmailKind }[]> {
  const col = bookingsCol(db);
  const ids = async (filter: Filter<BookingDoc>) =>
    (await col.find(filter, { projection: { _id: 1 } }).sort({ createdAt: 1 }).toArray()).map((d) => d._id);
  const confirmation = await ids({ status: "confirmed", ...retryable("confirmation", now) });
  const owner = await ids({
    $and: [
      { $or: [{ status: "confirmed" }, { status: "expired", flags: "late-payment" }] },
      retryable("owner", now),
    ],
  });
  const reminder = await ids({
    status: "confirmed",
    startsAt: { $gt: new Date(now), $lte: new Date(now + REMINDER_WINDOW) },
    ...retryable("reminder", now),
  });
  return [
    ...confirmation.map((id) => ({ id, kind: "confirmation" as const })),
    ...owner.map((id) => ({ id, kind: "owner" as const })),
    ...reminder.map((id) => ({ id, kind: "reminder" as const })),
  ];
}

export async function markEmail(db: Db, id: string, kind: EmailKind, state: "sent" | "failed" | "skipped"): Promise<void> {
  await bookingsCol(db).updateOne(
    { _id: id },
    { $set: { [`emails.${kind}.state`]: state }, $unset: { [`emails.${kind}.claimedAt`]: "" }, $inc: { [`emails.${kind}.attempts`]: 1 } },
  );
}

/**
 * Retention: 180 days after a booking's slot, its customer details become "removed" and its transaction ID
 * is dropped (the hash stays, so the ID stays used). Returns every booking past retention that still has a
 * screenshot, including ones purged on an earlier run whose delete failed: the caller deletes each blob and
 * then calls markScreenshotDeleted, so a failed delete is retried on the next run.
 */
export async function purgeOld(
  db: Db,
  now: number,
): Promise<{ purged: number; screenshots: { id: string; path: string }[] }> {
  const col = bookingsCol(db);
  const cutoff = new Date(now - RETENTION);
  const r = await col.updateMany(
    { startsAt: { $lt: cutoff }, name: { $ne: REMOVED } },
    { $set: { name: REMOVED, phone: REMOVED, email: REMOVED }, $unset: { upiRef: "", ocrRefHash: "" } },
  );
  const withShots = await col
    .find({ startsAt: { $lt: cutoff }, screenshotPath: { $type: "string" } }, { projection: { _id: 1, screenshotPath: 1 } })
    .sort({ startsAt: 1 })
    .toArray();
  return { purged: r.modifiedCount, screenshots: withShots.map((d) => ({ id: d._id, path: d.screenshotPath as string })) };
}

/** Call after the screenshot's blob is deleted. */
export async function markScreenshotDeleted(db: Db, id: string): Promise<void> {
  await bookingsCol(db).updateOne({ _id: id }, { $set: { screenshotPath: null } });
}
