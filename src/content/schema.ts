import { z } from "zod";
import { PAGE_SLUGS } from "./pages";

export const DAYS = [
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
] as const;
export const DayOfWeekSchema = z.enum(DAYS);
export type DayOfWeek = z.infer<typeof DayOfWeekSchema>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const httpsUrl = z.url({ protocol: /^https$/ });
const bookingUrl = z.union([
  httpsUrl,
  z.string().regex(/^\/(?![\/\\])\S*$/, "must be an https URL or a site path"),
]);

const upiId = z.string().regex(/^[A-Za-z0-9.\-_]{2,256}@[A-Za-z]{2,64}$/);

/** The bookable stations; each id is also a `prices` id. */
export const STATION_IDS = ["ps5-couch", "ps5-sim", "xbox-sim"] as const;
export const StationIdSchema = z.enum(STATION_IDS);
export type StationId = z.infer<typeof StationIdSchema>;

export const BookingSettingsSchema = z
  .object({
    firstHour: z.number().int().min(0).max(23),
    lastHour: z.number().int().min(0).max(23),
    windowDays: z.number().int().min(1).max(60),
    opensOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    holdMinutes: z.number().int().min(1).max(60),
    stations: z.array(StationIdSchema).min(1),
  })
  .strict()
  .refine((b) => b.firstHour <= b.lastHour, { message: "firstHour must not be after lastHour", path: ["lastHour"] });

/** Booking settings used when a settings document predates phase 3 (and as the bundled seed's values). */
export const DEFAULT_BOOKING: z.infer<typeof BookingSettingsSchema> = {
  firstHour: 11, lastHour: 22, windowDays: 14, opensOn: "2026-12-12", holdMinutes: 10,
  stations: ["ps5-couch", "ps5-sim", "xbox-sim"],
};

export const SettingsSchema = z
  .object({
    openingAt: z.iso.datetime({ offset: true }),
    timezone: z.literal("Asia/Kolkata"),
    hours: z
      .object({ opens: time, closes: time, days: z.array(DayOfWeekSchema).min(1) })
      .strict(),
    hoursText: z.string(),
    /** Header label once the club has opened (replaces "Opens <date>" and the countdown). */
    openLabel: z.string().min(1),
    address: z
      .object({
        line1: z.string(),
        street: z.string(),
        locality: z.string(),
        city: z.string(),
        region: z.string(),
        postalCode: z.string().optional(),
        landmark: z.string().min(1),
        country: z.literal("IN"),
      })
      .strict(),
    shortAddress: z.string(),
    whatsapp: z.string().regex(/^\+[1-9]\d{6,14}$/),
    instagram: z.string().regex(/^[A-Za-z0-9._]+$/),
    bookingUrl,
    bookingLabel: z.string().min(1),
    booking: BookingSettingsSchema.default(DEFAULT_BOOKING),
    upiId: upiId.optional(),
    upiName: z.string().min(1).optional(),
    mapsUrl: httpsUrl,
    paymentMethods: z.array(z.string().min(1)).min(1),
    houseRules: z.array(z.string().min(1)).min(1),
    geo: z
      .object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })
      .strict()
      .optional(),
    businessProfileUrl: httpsUrl.optional(),
  })
  .strict();

export const ZoneSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9]*$/),
    order: z.number().int().min(0),
    kicker: z.string(),
    title: z.string(),
    body: z.string(),
    price: z.string(),
    spotLabel: z.string().nullable(),
    cam: z.tuple([z.number(), z.number()]),
    yaw: z.number(),
    pitch: z.number(),
    at: z.tuple([z.number(), z.number(), z.number()]).nullable(),
    pageSlug: z.enum(PAGE_SLUGS).optional(),
  })
  .strict();

export const PriceItemSchema = z
  .object({
    id: z.string().min(1),
    item: z.string(),
    weekdayRate: z.number().int().nullable(),
    weekendRate: z.number().int().nullable(),
    unit: z.enum(["hour", "30 days", "session", "free", "info"]),
    note: z.string(),
    order: z.number().int().min(0),
  })
  .strict();

export const PageSchema = z
  .object({
    slug: z.enum(PAGE_SLUGS),
    title: z.string().min(1).max(70),
    description: z.string().min(1).max(160),
    heading: z.string().min(1),
    intro: z.string().min(1),
    sections: z.array(z.object({ heading: z.string().min(1), body: z.string().min(1) }).strict()),
    faq: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) }).strict()).optional(),
  })
  .strict();

export const EventSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
    title: z.string(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    description: z.string(),
    price: z.string(),
    bookingUrl: bookingUrl.optional(),
    published: z.boolean(),
  })
  .strict()
  .refine((e) => Date.parse(e.endsAt) > Date.parse(e.startsAt), {
    message: "endsAt must be after startsAt",
    path: ["endsAt"],
  });

const unique = (ids: string[]) => new Set(ids).size === ids.length;

export const SiteContentSchema = z
  .object({
    settings: SettingsSchema,
    zones: z.array(ZoneSchema),
    prices: z.array(PriceItemSchema),
    pages: z.array(PageSchema),
    events: z.array(EventSchema),
  })
  .strict()
  .refine((c) => unique(c.zones.map((z) => z.id)), {
    message: "zone ids must be unique",
    path: ["zones"],
  })
  .refine((c) => unique(c.prices.map((p) => p.id)), {
    message: "price ids must be unique",
    path: ["prices"],
  })
  .refine((c) => unique(c.pages.map((p) => p.slug)), {
    message: "page slugs must be unique",
    path: ["pages"],
  })
  .refine((c) => unique(c.events.map((e) => e.id)), {
    message: "event ids must be unique",
    path: ["events"],
  });

export type Settings = z.infer<typeof SettingsSchema>;
export type Zone = z.infer<typeof ZoneSchema>;
export type PriceItem = z.infer<typeof PriceItemSchema>;
export type Page = z.infer<typeof PageSchema>;
export type SiteEvent = z.infer<typeof EventSchema>;
export type SiteContent = {
  settings: Settings;
  zones: Zone[];
  prices: PriceItem[];
  pages: Page[];
  events: SiteEvent[];
};
