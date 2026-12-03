import { describe, expect, it } from "vitest";
import { upcomingEvents } from "@/content/events";
import type { SiteEvent } from "@/content/schema";

const NOW = Date.parse("2026-12-20T18:00:00+05:30");
const iso = (ms: number) => new Date(ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const ev = (id: string, start: number, end: number, published = true): SiteEvent => ({
  id, title: id, startsAt: iso(start), endsAt: iso(end), description: "", price: "", published,
});

describe("upcomingEvents", () => {
  it("excludes an event that ended a minute ago", () => {
    expect(upcomingEvents([ev("past", NOW - 3 * HOUR, NOW - MIN)], NOW)).toEqual([]);
  });
  it("includes an event that started an hour ago and is still running", () => {
    expect(upcomingEvents([ev("live", NOW - HOUR, NOW + HOUR)], NOW).map((e) => e.id)).toEqual(["live"]);
  });
  it("excludes unpublished events", () => {
    expect(upcomingEvents([ev("draft", NOW + HOUR, NOW + 2 * HOUR, false)], NOW)).toEqual([]);
  });
  it("sorts by start time without mutating the input", () => {
    const input = [ev("c", NOW + 3 * HOUR, NOW + 4 * HOUR), ev("a", NOW + HOUR, NOW + 2 * HOUR), ev("b", NOW + 2 * HOUR, NOW + 3 * HOUR)];
    expect(upcomingEvents(input, NOW).map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(input.map((e) => e.id)).toEqual(["c", "a", "b"]);
  });
});
