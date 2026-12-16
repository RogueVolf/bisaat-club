import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GAME_CATEGORIES, GAMES, gameImage } from "@/content/games";

const PUBLIC = path.resolve(__dirname, "../../../public");

describe("games", () => {
  it("flattens categories in order", () => {
    expect(GAMES).toEqual(GAME_CATEGORIES.flatMap((c) => c.games));
    expect(GAME_CATEGORIES.map((c) => c.title)).toEqual([
      "Strategy",
      "Party and word games",
      "Card games",
      "Traditional Indian games",
      "Also on the shelf",
    ]);
  });

  it("has unique, url-safe slugs", () => {
    const slugs = GAMES.map((g) => g.slug);
    expect(new Set(slugs).size, "duplicate slug").toBe(slugs.length);
    for (const s of slugs) expect(s, s).toMatch(/^[a-z0-9][a-z0-9-]*$/);
  });

  it("has a non-empty name for every game", () => {
    for (const g of GAMES) expect(g.name.length, g.slug).toBeGreaterThan(0);
  });

  it("has a committed tile image for every game", () => {
    for (const g of GAMES) {
      const rel = gameImage(g.slug).replace(/^\//, "");
      expect(existsSync(path.join(PUBLIC, rel)), `${rel} missing`).toBe(true);
    }
  });
});
