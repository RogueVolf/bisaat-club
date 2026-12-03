import { describe, expect, it } from "vitest";
import { pageTitle } from "@/content/pages";
import { SEED } from "@/content/seed";

describe("pageTitle", () => {
  it("appends the brand", () => {
    expect(pageTitle("Prices: PS5 in Bangalore")).toBe("Prices: PS5 in Bangalore · Bisaat Club");
  });
  it("does not double a brand the title already names", () => {
    expect(pageTitle("Visit Bisaat Club: address")).toBe("Visit Bisaat Club: address");
  });
  it("names the brand exactly once on every seed page, within a sensible length", () => {
    for (const p of SEED.pages) {
      const t = pageTitle(p.title);
      expect(t.split("Bisaat Club").length - 1, p.slug).toBe(1);
      expect(t.length, p.slug).toBeLessThanOrEqual(75);
    }
  });
});
