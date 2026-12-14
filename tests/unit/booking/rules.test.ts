import { describe, expect, it } from "vitest";
import { SEED } from "@/content/seed";
import { SettingsSchema } from "@/content/schema";
import {
  bookableDates, formatHour, isWeekend, istHourNow, istToday, lockId, priceFor, slotEnd, startHours, validateSelection,
} from "@/booking/rules";

const S = SEED.settings;
// 2026-12-09 10:00 IST
const NOW = Date.parse("2026-12-09T10:00:00+05:30");

describe("time helpers", () => {
  it("reads IST date and hour", () => {
    expect(istToday(Date.parse("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
    expect(istHourNow(Date.parse("2026-12-15T14:30:00+05:30"))).toBe(14);
  });
  it("knows weekends", () => {
    expect(isWeekend("2026-12-12")).toBe(true);
    expect(isWeekend("2026-12-13")).toBe(true);
    expect(isWeekend("2026-12-14")).toBe(false);
    expect(isWeekend("2026-12-11")).toBe(false);
  });
});

describe("bookableDates", () => {
  it("starts at opensOn and spans the window", () => {
    const d = bookableDates(S, NOW);
    expect(d[0]).toBe("2026-12-12");
    expect(d.at(-1)).toBe("2026-12-23");
  });
});

describe("startHours", () => {
  it("excludes started hours today", () => {
    expect(startHours(S, "2026-12-15", Date.parse("2026-12-15T14:30:00+05:30"))).toEqual([15, 16, 17, 18, 19, 20, 21, 22]);
  });
  it("gives the full day later", () => {
    expect(startHours(S, "2026-12-16", Date.parse("2026-12-15T14:30:00+05:30"))).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
  });
});

describe("validateSelection", () => {
  const ok = { station: "ps5-sim", date: "2026-12-15", start: 18, hours: 2 };
  it("accepts a good selection", () => {
    expect(validateSelection(S, ok, NOW)).toEqual({ ok: true, hours: [18, 19] });
  });
  it("rejects bad input", () => {
    expect(validateSelection(S, { ...ok, start: 22, hours: 2 }, NOW)).toEqual({ ok: false, reason: "hours" });
    expect(validateSelection(S, { ...ok, hours: 5 }, NOW)).toEqual({ ok: false, reason: "hours" });
    expect(validateSelection(S, { ...ok, hours: 0 }, NOW)).toEqual({ ok: false, reason: "hours" });
    expect(validateSelection(S, { ...ok, date: "2026-12-11" }, NOW)).toEqual({ ok: false, reason: "date" });
    expect(validateSelection(S, { ...ok, date: "2026-12-24" }, NOW)).toEqual({ ok: false, reason: "date" });
    expect(validateSelection(S, { ...ok, station: "nope" }, NOW)).toEqual({ ok: false, reason: "station" });
    const later = Date.parse("2026-12-15T14:30:00+05:30");
    expect(validateSelection(S, { ...ok, start: 14, hours: 1 }, later)).toEqual({ ok: false, reason: "past" });
    expect(validateSelection(S, { ...ok, start: 15, hours: 1 }, later)).toEqual({ ok: true, hours: [15] });
  });
});

describe("priceFor / slotEnd / formatHour / lockId", () => {
  it("prices weekday and weekend", () => {
    expect(priceFor(SEED.prices, "ps5-sim", "2026-12-12", 2)).toBe(1300);
    expect(priceFor(SEED.prices, "ps5-sim", "2026-12-14", 2)).toBe(1000);
  });
  it("formats", () => {
    expect(slotEnd(20, 2)).toBe(22);
    expect([11, 12, 22, 23].map(formatHour)).toEqual(["11 AM", "12 PM", "10 PM", "11 PM"]);
    expect(lockId("ps5-sim", "2026-12-12", 18)).toBe("ps5-sim:2026-12-12:18");
  });
});

describe("booking settings schema", () => {
  it("SEED parses, and a missing booking takes the default", () => {
    expect(SettingsSchema.safeParse(S).success).toBe(true);
    const { booking: _b, ...rest } = S;
    void _b;
    const r = SettingsSchema.safeParse(rest);
    expect(r.success && r.data.booking).toEqual(S.booking);
  });
  it("validates upiId", () => {
    expect(SettingsSchema.safeParse({ ...S, upiId: "bisaat@okaxis" }).success).toBe(true);
    expect(SettingsSchema.safeParse({ ...S, upiId: "bad" }).success).toBe(false);
  });
  it("requires firstHour <= lastHour", () => {
    const at = (firstHour: number, lastHour: number) =>
      SettingsSchema.safeParse({ ...S, booking: { ...S.booking, firstHour, lastHour } }).success;
    expect(at(11, 22)).toBe(true);
    expect(at(15, 15)).toBe(true);
    expect(at(22, 11)).toBe(false);
  });
  it("accepts only the three known stations", () => {
    const with_ = (stations: string[]) =>
      SettingsSchema.safeParse({ ...S, booking: { ...S.booking, stations } }).success;
    expect(with_(["ps5-couch", "ps5-sim", "xbox-sim"])).toBe(true);
    expect(with_(["ps5-sim"])).toBe(true);
    expect(with_(["ps5-sim", "pool-table"])).toBe(false);
    expect(with_([])).toBe(false);
  });
});

describe("station units", () => {
  it("the PS5 couch station has two lock ids per hour (the first as before), the others one", async () => {
    const { unitLockIds, unitsOf } = await import("@/booking/rules");
    expect(unitsOf("ps5-couch")).toBe(2);
    expect(unitLockIds("ps5-couch", "2026-12-12", 18)).toEqual(["ps5-couch:2026-12-12:18", "ps5-couch:2026-12-12:18:2"]);
    expect(unitLockIds("ps5-sim", "2026-12-12", 18)).toEqual(["ps5-sim:2026-12-12:18"]);
    expect(unitLockIds("xbox-sim", "2026-12-12", 11)).toEqual(["xbox-sim:2026-12-12:11"]);
  });
});
