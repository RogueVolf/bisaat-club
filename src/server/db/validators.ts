// No `server-only` import: scripts/seed.ts uses this module.

import { PAGE_SLUGS } from "../../content/pages";
import { STATION_IDS } from "../../content/schema";

export const COLLECTIONS = {
  settings: "settings", zones: "zones", prices: "prices", pages: "pages", events: "events",
  bookings: "bookings", slotLocks: "slotLocks", rateLimits: "rateLimits", menu: "menu",
} as const;

const str = { bsonType: "string" };
const int = { bsonType: ["int", "long"] };
const num = { bsonType: ["int", "long", "double"] };
const nullableInt = { bsonType: ["int", "long", "null"] };

// Patterns mirror the zod rules in src/content/schema.ts (tests/unit/server/validators.test.ts runs both on
// the same samples). They are PCRE, anchored with \z (end of subject, unlike `$`, which tolerates a
// trailing newline). Mongo has no URL parser, so the https pattern is a conservative subset of zod's.
export const PATTERNS = {
  openingAt:
    "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)\\z",
  time: "^([01]\\d|2[0-3]):[0-5]\\d\\z",
  whatsapp: "^\\+[1-9]\\d{6,14}\\z",
  instagram: "^[A-Za-z0-9._]+\\z",
  httpsUrl: "^https://[^\\s/?#\\\\]+(?:[/?#]\\S*)?\\z",
  bookingUrl: "^(?:https://[^\\s/?#\\\\]+(?:[/?#]\\S*)?|/(?![/\\\\])\\S*)\\z",
  zoneId: "^[a-z][a-z0-9]*\\z",
  upiId: "^[A-Za-z0-9.\\-_]{2,256}@[A-Za-z]{2,64}\\z",
  isoDate: "^\\d{4}-\\d{2}-\\d{2}\\z",
  eventId: "^[a-z0-9][a-z0-9-]*\\z",
  bookingRef: "^BC-[2-9A-HJ-NP-Z]{4}\\z",
  encrypted: "^enc\\.v1\\.",
  personal: "^(?:enc\\.v1\\.|removed\\z)",
  hmac: "^[0-9a-f]{64}\\z",
} as const;

const pat = (pattern: string) => ({ bsonType: "string", pattern });
const nonEmpty = { bsonType: "string", minLength: 1 };

function strict(properties: Record<string, object>, required: string[], idType: object = str) {
  return {
    $jsonSchema: {
      bsonType: "object",
      required: ["_id", ...required],
      additionalProperties: false,
      properties: { _id: idType, ...properties },
    },
  };
}

const emailStatus = {
  bsonType: "object",
  required: ["state", "attempts"],
  additionalProperties: false,
  properties: {
    state: { enum: ["pending", "sending", "sent", "failed", "skipped"] },
    attempts: { ...int, minimum: 0 },
    claimedAt: { bsonType: "date" },
  },
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const VALIDATORS: Record<keyof typeof COLLECTIONS, object> = {
  settings: strict(
    {
      openingAt: pat(PATTERNS.openingAt),
      timezone: { enum: ["Asia/Kolkata"] },
      hours: {
        bsonType: "object",
        required: ["opens", "closes", "days"],
        additionalProperties: false,
        properties: {
          opens: pat(PATTERNS.time),
          closes: pat(PATTERNS.time),
          days: { bsonType: "array", minItems: 1, items: { enum: DAYS } },
        },
      },
      hoursText: str,
      openLabel: nonEmpty,
      address: {
        bsonType: "object",
        required: ["line1", "street", "locality", "city", "region", "landmark", "country"],
        additionalProperties: false,
        properties: {
          line1: str, street: str, locality: str, city: str, region: str,
          postalCode: str, landmark: nonEmpty, country: { enum: ["IN"] },
        },
      },
      shortAddress: str,
      whatsapp: pat(PATTERNS.whatsapp),
      instagram: pat(PATTERNS.instagram),
      bookingUrl: pat(PATTERNS.bookingUrl),
      bookingLabel: nonEmpty,
      booking: {
        bsonType: "object",
        required: ["firstHour", "lastHour", "windowDays", "opensOn", "holdMinutes", "stations"],
        additionalProperties: false,
        properties: {
          firstHour: { ...int, minimum: 0, maximum: 23 },
          lastHour: { ...int, minimum: 0, maximum: 23 },
          windowDays: { ...int, minimum: 1, maximum: 60 },
          opensOn: pat(PATTERNS.isoDate),
          holdMinutes: { ...int, minimum: 1, maximum: 60 },
          stations: { bsonType: "array", minItems: 1, items: { enum: [...STATION_IDS] } },
        },
      },
      upiId: pat(PATTERNS.upiId),
      upiName: nonEmpty,
      mapsUrl: pat(PATTERNS.httpsUrl),
      paymentMethods: { bsonType: "array", minItems: 1, items: nonEmpty },
      houseRules: { bsonType: "array", minItems: 1, items: nonEmpty },
      geo: {
        bsonType: "object",
        required: ["latitude", "longitude"],
        additionalProperties: false,
        properties: {
          latitude: { bsonType: ["int", "long", "double"], minimum: -90, maximum: 90 },
          longitude: { bsonType: ["int", "long", "double"], minimum: -180, maximum: 180 },
        },
      },
      businessProfileUrl: pat(PATTERNS.httpsUrl),
    },
    [
      "openingAt", "timezone", "hours", "hoursText", "openLabel", "address", "shortAddress",
      "whatsapp", "instagram", "bookingUrl", "bookingLabel", "mapsUrl", "paymentMethods", "houseRules",
    ],
  ),
  zones: strict(
    {
      id: pat(PATTERNS.zoneId),
      order: int,
      kicker: str,
      title: str,
      body: str,
      price: str,
      spotLabel: { bsonType: ["string", "null"] },
      cam: { bsonType: "array", minItems: 2, maxItems: 2, items: num },
      yaw: num,
      pitch: num,
      at: { bsonType: ["array", "null"], minItems: 3, maxItems: 3, items: num },
      pageSlug: { enum: [...PAGE_SLUGS] },
    },
    ["id", "order", "kicker", "title", "body", "price", "spotLabel", "cam", "yaw", "pitch", "at"],
  ),
  prices: strict(
    {
      id: nonEmpty,
      item: str,
      weekdayRate: nullableInt,
      weekendRate: nullableInt,
      unit: { enum: ["hour", "30 days", "session", "free", "info"] },
      note: str,
      order: int,
    },
    ["id", "item", "weekdayRate", "weekendRate", "unit", "note", "order"],
  ),
  pages: strict(
    {
      slug: { enum: [...PAGE_SLUGS] },
      title: { bsonType: "string", minLength: 1, maxLength: 70 },
      description: { bsonType: "string", minLength: 1, maxLength: 160 },
      heading: nonEmpty,
      intro: nonEmpty,
      sections: {
        bsonType: "array",
        items: {
          bsonType: "object",
          required: ["heading", "body"],
          additionalProperties: false,
          properties: { heading: nonEmpty, body: nonEmpty },
        },
      },
      faq: {
        bsonType: "array",
        items: {
          bsonType: "object",
          required: ["question", "answer"],
          additionalProperties: false,
          properties: { question: nonEmpty, answer: nonEmpty },
        },
      },
    },
    ["slug", "title", "description", "heading", "intro", "sections"],
  ),
  // endsAt > startsAt cannot be expressed in $jsonSchema; the app's zod schema enforces it.
  events: strict(
    {
      id: pat(PATTERNS.eventId),
      title: str,
      startsAt: pat(PATTERNS.openingAt),
      endsAt: pat(PATTERNS.openingAt),
      description: str,
      price: str,
      bookingUrl: pat(PATTERNS.bookingUrl),
      published: { bsonType: "bool" },
    },
    ["id", "title", "startsAt", "endsAt", "description", "price", "published"],
  ),
  // Personal fields only accept field-encryption ciphertext, or "removed" once purged, so plaintext can never be
  // written by mistake. Hashes are hex HMAC-SHA256. upiRefHash is omitted until set (never null): its unique
  // index is partial on $exists.
  bookings: strict(
    {
      ref: pat(PATTERNS.bookingRef),
      token: nonEmpty,
      station: { enum: [...STATION_IDS] },
      date: pat(PATTERNS.isoDate),
      hours: { bsonType: "array", minItems: 1, maxItems: 12, items: { ...int, minimum: 0, maximum: 23 } },
      startsAt: { bsonType: "date" },
      amount: { ...int, minimum: 0 },
      status: { enum: ["held", "confirmed", "reversed", "expired"] },
      source: { enum: ["online", "admin"] },
      name: pat(PATTERNS.personal),
      phone: pat(PATTERNS.personal),
      email: pat(PATTERNS.personal),
      upiRef: pat(PATTERNS.encrypted),
      upiRefHash: pat(PATTERNS.hmac),
      ocrRefHash: pat(PATTERNS.hmac),
      ipKey: pat(PATTERNS.hmac),
      upiRefSource: { enum: ["ocr", "typed"] },
      screenshotPath: { bsonType: ["string", "null"] },
      flags: { bsonType: "array", items: { enum: ["typed-ref", "amount-not-seen", "late-payment", "no-screenshot"] } },
      note: str,
      emails: {
        bsonType: "object",
        required: ["confirmation", "owner", "reminder"],
        additionalProperties: false,
        properties: { confirmation: emailStatus, owner: emailStatus, reminder: emailStatus },
      },
      createdAt: { bsonType: "date" },
      holdExpiresAt: { bsonType: ["date", "null"] },
      confirmedAt: { bsonType: ["date", "null"] },
      reversedAt: { bsonType: ["date", "null"] },
      reverseReason: str,
    },
    [
      "ref", "token", "station", "date", "hours", "startsAt", "amount", "status", "source", "name", "flags", "emails",
      "createdAt", "holdExpiresAt", "confirmedAt", "reversedAt",
    ],
    { bsonType: ["string", "objectId"] },
  ),
  // The owner-editable Food & Drinks menu. Edited from /admin, read by the public /food page; both go through the
  // bisaat_app bookings user, so it needs readWrite on this collection too. _id is an ObjectId.
  menu: strict(
    {
      name: { bsonType: "string", minLength: 1, maxLength: 80 },
      category: { bsonType: "string", maxLength: 40 },
      price: { bsonType: "string", maxLength: 40 },
      available: { bsonType: "bool" },
      order: int,
      updatedAt: { bsonType: "date" },
    },
    ["name", "category", "price", "available", "order", "updatedAt"],
    { bsonType: "objectId" },
  ),
  slotLocks: strict(
    {
      bookingId: str,
      expiresAt: { bsonType: ["date", "null"] },
    },
    ["bookingId"],
  ),
  rateLimits: strict(
    {
      count: int,
      expiresAt: { bsonType: "date" },
    },
    ["expiresAt"],
  ),
};

export const VALIDATION_OPTIONS = { validationLevel: "strict", validationAction: "error" } as const;
