import { describe, expect, it } from "vitest";
import { SiteContentSchema, ZoneSchema, SettingsSchema, PageSchema, EventSchema } from "@/content/schema";
import { SEED } from "@/content/seed";

/* Zone copy from the reference page; poses are the phase 2 viewpoints in the larger room (phase 1 poses: scripts/seed.ts PHASE1_POSES). */
const REF_ZONES = {
  door: { kicker: 'Stay as long as you like', title: 'Play. Read. Stay.',
    body: 'PS5, sim racing, board games and a free library on one floor. Open 11 AM to 11 PM, every day. One rule: no laptops.', price: '',
    cam: [5.43, 7.25], yaw: 30, pitch: -8, at: null },
  ps5: { kicker: 'Along the left wall', title: 'PS5 corner',
    body: 'Bean bags at one screen, a sofa at the other. Up to four players each. EA FC 27, GTA 6, Tekken 8 and more.', price: '₹300 an hour on weekdays, ₹500 on weekends',
    cam: [5.5, 3.5], yaw: -90, pitch: -11, at: [1.5, 1.0, 3.45] },
  race: { kicker: 'Against the far wall', title: 'Sim racing',
    body: 'Two F1-style cockpits, same price: PS5 with a Thrustmaster T248R, Xbox with a Logitech G920. Gran Turismo 7 and F1 25.', price: '₹500 an hour on weekdays, ₹650 on weekends',
    cam: [6.08, 5.3], yaw: 0, pitch: -8, at: [6.03, 1.3, 1.2] },
  games: { kicker: 'In the middle of the room', title: 'Board games',
    body: 'The chill zone. Pick a table, open a box, lose track of the afternoon. Coffee and canned drinks at the counter.', price: '₹500 for 30 days of board games',
    cam: [6.55, 5.84], yaw: 62, pitch: -14, at: [9.66, 1.0, 4.06] },
  baithak: { kicker: 'Every Thursday, 7 PM to 10 PM', title: 'Bisaat Baithak',
    body: "Our weekly game night. Come alone or bring friends. We'll find you a table and teach you the game. The first one is Thursday 17 December 2026.", price: '₹250 per person, with board games and a canned drink',
    cam: [6.55, 5.84], yaw: 62, pitch: -14, at: null },
  lib: { kicker: 'By the long windows', title: 'Reading room',
    body: 'A bookshelf at each end and reading lamps on the tables. 500+ books, run by Safar-e-Siyahi. Borrow one or read it here.', price: 'Always free',
    cam: [11.47, 5.27], yaw: 52, pitch: -11, at: [14.2, 1.2, 3.78] },
  desk: { kicker: 'At the counter, by the door', title: 'The Pantry',
    body: "Coffee, tea and canned drinks, plus a few snacks that change through the week. See what's on today on the food and drinks page.", price: '',
    cam: [6.4, 4.6], yaw: 141, pitch: -10, at: [8.33, 1.3, 6.9] },
};
const REF_MAPS = "https://maps.app.goo.gl/CsqWQugs4k1pboaD9";

describe("settings written before phase 3", () => {
  it("parses without `booking`, with the default, and keeps the owner's edits", () => {
    const { booking: _b, ...old } = SEED.settings;
    void _b;
    const parsed = SettingsSchema.parse({
      ...old, bookingUrl: "https://wa.me/919945205694", bookingLabel: "Book on WhatsApp",
      businessProfileUrl: "https://business.google.com/n/x", geo: { latitude: 12.99, longitude: 77.62 },
    });
    expect(parsed.booking).toEqual(SEED.settings.booking);
    expect(parsed.bookingUrl).toBe("https://wa.me/919945205694");
    expect(parsed.businessProfileUrl).toBe("https://business.google.com/n/x");
    expect(parsed.geo).toEqual({ latitude: 12.99, longitude: 77.62 });
  });
});

describe("SEED", () => {
  it("parses and has ordered zone ids", () => {
    expect(() => SiteContentSchema.parse(SEED)).not.toThrow();
    expect(SEED.zones.map((z) => z.id)).toEqual(["door", "ps5", "race", "games", "baithak", "lib", "desk"]);
    expect(SEED.zones.map((z) => z.order)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("zones match the reference", () => {
    for (const z of SEED.zones) {
      const ref = REF_ZONES[z.id as keyof typeof REF_ZONES];
      expect({
        kicker: z.kicker, title: z.title, body: z.body, price: z.price,
        cam: z.cam, yaw: z.yaw, pitch: z.pitch, at: z.at,
      }).toEqual(ref);
    }
  });

  it("spot labels", () => {
    expect(SEED.zones.map((z) => z.spotLabel)).toEqual([
      null, "PS5 corner", "Sim rigs", "Board games", null, "Reading room", "Pantry",
    ]);
  });

  it("settings", () => {
    const s = SEED.settings;
    expect(s.openingAt).toBe("2026-12-12T11:00:00+05:30");
    expect(s.bookingUrl).toBe("/book");
    expect(s.bookingLabel).toBe("Book a slot");
    expect(s.whatsapp).toBe("+919945205694");
    expect(s.instagram).toBe("bisaatclub");
    expect(s.hours.opens).toBe("11:00");
    expect(s.hours.closes).toBe("23:00");
    expect(s.hours.days).toHaveLength(7);
    expect(s.hoursText).toBe("11 AM to 11 PM");
    expect(s.shortAddress).toBe("5th Floor, Gold Mani Business Center");
    expect(s.address).toEqual({
      line1: "5th Floor, Gold Mani Business Center", street: "39/1, Coles Road", locality: "Frazer Town",
      city: "Bangalore", region: "Karnataka", postalCode: "560005",
      landmark: "Take the lift to the 4th floor, then one flight of stairs up.", country: "IN",
    });
    expect(s.geo).toEqual({ latitude: 12.9954352, longitude: 77.6142372 });
    expect(s.openLabel).toBe("Now open");
    expect(s.mapsUrl).toBe(REF_MAPS);
  });

  it("price item names", () => {
    expect(SEED.prices.map((x) => x.item)).toEqual([
      "PS5 couch, up to 4 players", "Sim racing rig", "Play longer, pay less", "Student Hour",
      "Chill-zone pass", "Safar-e-Siyahi library", "Coffee and canned drinks",
    ]);
  });

  it("prices", () => {
    const p = Object.fromEntries(SEED.prices.map((x) => [x.id, x]));
    expect(p["ps5-couch"]).toMatchObject({ weekdayRate: 300, weekendRate: 500, unit: "hour", note: "One price for the whole couch" });
    expect(p["sim-rig"]).toMatchObject({
      weekdayRate: 500, weekendRate: 650, unit: "hour",
      note: "Two rigs, same price: PS5 with Thrustmaster T248R, Xbox with Logitech G920",
    });
    expect(p["ps5-sim"]).toBeUndefined();
    expect(p["xbox-sim"]).toBeUndefined();
    expect(p["play-longer"]).toMatchObject({ unit: "info", note: "5% off every hour after the first, when you keep playing without a break" });
    expect(p["student-hour"]).toMatchObject({ unit: "session", note: "30% off on weekdays, 11 AM to 4 PM, with a valid student ID" });
    expect(p["chill-pass"]).toMatchObject({ weekdayRate: 500, weekendRate: 500, unit: "30 days", note: "30 days of board games, for everyone" });
    expect(p["library"]).toMatchObject({ unit: "free", note: "500+ books, free to read here or borrow" });
    expect(p["drinks"]).toMatchObject({ unit: "info", note: "Available at the club" });
  });
});

describe("brief wording", () => {
  const all = JSON.stringify(SEED);
  it("has no chai, no Centre, and no free chill-zone pass with gaming", () => {
    for (const banned of [/chai/i, /Centre/, /books gaming/i, /free for anyone/i, /free if you book/i, /9 AM/, /09:00/, /Bengaluru/]) {
      expect(all).not.toMatch(banned);
    }
  });
  it("has no ₹400 or ₹550 Xbox price left", () => {
    expect(all).not.toMatch(/₹(400|550)\b/);
    expect(SEED.prices.flatMap((p) => [p.weekdayRate, p.weekendRate])).not.toContain(400);
    expect(SEED.prices.flatMap((p) => [p.weekdayRate, p.weekendRate])).not.toContain(550);
  });
});

describe("rejects", () => {
  it("unknown zone key", () => {
    expect(ZoneSchema.safeParse({ ...SEED.zones[0], extra: 1 }).success).toBe(false);
  });
  it("javascript: and http bookingUrl", () => {
    for (const bookingUrl of ["javascript:alert(1)", "http://x", "//evil.com", "/\\evil.com"]) {
      expect(SettingsSchema.safeParse({ ...SEED.settings, bookingUrl }).success).toBe(false);
    }
  });
  it("accepts a site path bookingUrl", () => {
    expect(SettingsSchema.safeParse({ ...SEED.settings, bookingUrl: "/book" }).success).toBe(true);
  });
  it("non-https mapsUrl", () => {
    expect(SettingsSchema.safeParse({ ...SEED.settings, mapsUrl: "http://maps.example" }).success).toBe(false);
  });
  it("zone id with a dash", () => {
    expect(ZoneSchema.safeParse({ ...SEED.zones[0], id: "lib-night" }).success).toBe(false);
  });
  it("duplicate zone ids", () => {
    expect(SiteContentSchema.safeParse({ ...SEED, zones: [SEED.zones[0], SEED.zones[0]] }).success).toBe(false);
  });
  it("duplicate price ids", () => {
    expect(SiteContentSchema.safeParse({ ...SEED, prices: [SEED.prices[0], SEED.prices[0]] }).success).toBe(false);
  });
  it("an event ending when it starts", () => {
    const e = { id: "quiz", title: "Quiz", startsAt: "2026-12-20T18:00:00+05:30", endsAt: "2026-12-20T18:00:00+05:30", description: "d", price: "Free", published: true };
    expect(EventSchema.safeParse({ ...e, endsAt: "2026-12-20T20:00:00+05:30" }).success).toBe(true);
    expect(EventSchema.safeParse(e).success).toBe(false);
  });
  it("an unknown page slug", () => {
    expect(PageSchema.safeParse({ ...SEED.pages[0], slug: "nope" }).success).toBe(false);
  });
  it("a 161 character page description", () => {
    expect(PageSchema.safeParse({ ...SEED.pages[0], description: "x".repeat(160) }).success).toBe(true);
    expect(PageSchema.safeParse({ ...SEED.pages[0], description: "x".repeat(161) }).success).toBe(false);
  });
  it("latitude 91", () => {
    expect(SettingsSchema.safeParse({ ...SEED.settings, geo: { latitude: 91, longitude: 77 } }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...SEED.settings, geo: { latitude: 13, longitude: 77 } }).success).toBe(true);
  });
  it("settings without paymentMethods", () => {
    const { paymentMethods, ...rest } = SEED.settings;
    void paymentMethods;
    expect(SettingsSchema.safeParse(rest).success).toBe(false);
  });
  it("a zone pageSlug that is not a page", () => {
    expect(ZoneSchema.safeParse({ ...SEED.zones[1], pageSlug: "nope" }).success).toBe(false);
  });
  it("duplicate page slugs and event ids", () => {
    expect(SiteContentSchema.safeParse({ ...SEED, pages: [SEED.pages[0], SEED.pages[0]] }).success).toBe(false);
    const e = { id: "quiz", title: "Quiz", startsAt: "2026-12-20T18:00:00+05:30", endsAt: "2026-12-20T20:00:00+05:30", description: "d", price: "Free", published: true };
    expect(SiteContentSchema.safeParse({ ...SEED, events: [e, e] }).success).toBe(false);
  });
});
