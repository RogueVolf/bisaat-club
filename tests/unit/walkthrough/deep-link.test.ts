import { describe, expect, it, vi } from "vitest";
import { MODE_BOOT_SCRIPT, MODE_KEY, initialMode, parseDeepLink, readStoredMode, storeMode } from "@/walkthrough/deep-link";
import { SEED } from "@/content/seed";

const ids = SEED.zones.map((z) => z.id);

describe("parseDeepLink", () => {
  it.each([
    ["#lib", { zone: "lib", mode: null }],
    ["#lib-night", { zone: "lib", mode: "night" }],
    ["#night", { zone: null, mode: "night" }],
    ["#lib-day", { zone: "lib", mode: "day" }],
    ["#door-night", { zone: null, mode: "night" }],
    ["#door", { zone: null, mode: null }],
    ["#foo", { zone: null, mode: null }],
    ["", { zone: null, mode: null }],
    ["#night-lib", { zone: null, mode: "night" }],
    ["#lib-day-night", { zone: "lib", mode: "night" }],
  ])("%s", (hash, expected) => {
    expect(parseDeepLink(hash, ids)).toEqual(expected);
  });
});

/** Runs the inline <head> script against a fake page and returns the data-mode it sets. */
function runBoot(hash: string, prefersDark: boolean | null, stored: string | null | "throws" = null): string | undefined {
  return runBootData(hash, prefersDark, stored).mode;
}

/** Runs the inline <head> script against a fake page and returns everything it sets on <html>. */
function runBootData(hash: string, prefersDark: boolean | null, stored: string | null | "throws" = null): Record<string, string> {
  const html = { dataset: {} as Record<string, string> };
  const win = { matchMedia: prefersDark === null ? undefined : (q: string) => ({ matches: q === "(prefers-color-scheme: dark)" && prefersDark }) };
  const storage = {
    getItem: (k: string) => {
      if (stored === "throws") throw new Error("blocked");
      return k === MODE_KEY ? stored : null;
    },
  };
  new Function("location", "window", "document", "localStorage", MODE_BOOT_SCRIPT)({ hash }, win, { documentElement: html }, storage);
  return html.dataset;
}

describe("MODE_BOOT_SCRIPT (sets data-mode before first paint, same rules as the controller's start)", () => {
  const hashes = ["#lib", "#lib-night", "#night", "#lib-day", "#door-night", "#door", "#foo", "", "#night-lib", "#lib-day-night", "#day"];
  const stores = [null, "night", "day", "bogus", "throws"] as const;
  it.each(hashes.flatMap((h) => [true, false, null].flatMap((d) => stores.map((st) => [h, d, st] as const))))(
    "%s, prefers dark %s, stored %s",
    (hash, dark, stored) => {
      // Same rule as the controller and the inner-page toggle: deep link > stored choice > system scheme
      const st = stored === "night" || stored === "day" ? stored : null;
      const expected = initialMode(parseDeepLink(hash, ids).mode, st, !!dark);
      expect(runBoot(hash, dark, stored)).toBe(expected);
    },
  );
  it.each([...hashes, "#ps5", "#race-night", "#games-day", "#desk", "#Lib", "#lib2", "#2lib", "#-lib", "#lib<x"])(
    "%s sets data-zone for the poster like parseDeepLink picks the zone (unknown is the door)",
    (hash) => {
      const zone = runBootData(hash, false).zone;
      expect(zone).toMatch(/^[a-z][a-z0-9]*$/);
      // CSS only knows the zone ids; any other value shows the door poster, as parseDeepLink falls back to the door
      expect(ids.includes(zone) ? zone : "door").toBe(parseDeepLink(hash, ids).zone ?? "door");
    },
  );
  it("sets data-zone even when storage and matchMedia are missing", () => {
    expect(runBootData("#lib", null, "throws").zone).toBe("lib");
  });
  it("is a single self-contained statement with no closing script tag", () => {
    expect(MODE_BOOT_SCRIPT).not.toMatch(/<\/script/i);
    expect(MODE_BOOT_SCRIPT.length).toBeLessThan(400);
  });
});

describe("initialMode", () => {
  it("prefers the deep link, then the stored choice, then the system scheme", () => {
    expect(initialMode("day", "night", true)).toBe("day");
    expect(initialMode("night", "day", false)).toBe("night");
    expect(initialMode(null, "night", false)).toBe("night");
    expect(initialMode(null, "day", true)).toBe("day");
    expect(initialMode(null, null, true)).toBe("night");
    expect(initialMode(null, null, false)).toBe("day");
  });
});

describe("stored day/night choice", () => {
  const fake = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it("round-trips through localStorage under bisaat-mode", () => {
    const ls = fake();
    vi.stubGlobal("localStorage", ls);
    expect(readStoredMode()).toBeNull();
    storeMode("night");
    expect(ls.getItem("bisaat-mode")).toBe("night");
    expect(readStoredMode()).toBe("night");
    ls.setItem("bisaat-mode", "purple");
    expect(readStoredMode()).toBeNull();
    vi.unstubAllGlobals();
  });
  it("never throws when storage is blocked", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } });
    expect(readStoredMode()).toBeNull();
    expect(() => storeMode("day")).not.toThrow();
    vi.unstubAllGlobals();
  });
});
