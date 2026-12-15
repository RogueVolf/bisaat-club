import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SEED } from "@/content/seed";
import { POSTER_MODES, POSTER_SHAPES, posterPath, posterPreloadMedia } from "@/walkthrough/posters";

const root = path.resolve(__dirname, "../..");
const zones = SEED.zones.map((z) => z.id);
const all = zones.flatMap((z) => POSTER_MODES.flatMap((m) => (Object.keys(POSTER_SHAPES) as (keyof typeof POSTER_SHAPES)[]).map((s) => posterPath(z, m, s))));
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");

describe("room posters", () => {
  it("there are 28: seven zones, day and night, portrait and landscape", () => {
    expect(zones).toEqual(["door", "ps5", "race", "games", "baithak", "lib", "desk"]);
    expect(new Set(all).size).toBe(28);
    expect(all).toContain("/posters/door-day-portrait.webp");
  });

  it.each(all)("%s exists and is at most 40 KB", (p) => {
    const file = path.join(root, "public", p);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(40960);
  });

  it.each(all)("%s has the capture size", async (p) => {
    const shape = POSTER_SHAPES[p.endsWith("-portrait.webp") ? "portrait" : "landscape"];
    const m = await sharp(path.join(root, "public", p)).metadata();
    expect([m.width, m.height]).toEqual([shape.width * shape.scale, shape.height * shape.scale]);
  });

  it("globals.css names every poster and picks the shape from #view's own shape (square or wider: landscape)", () => {
    for (const p of all) expect(css, p).toContain(`url(${p})`);
    expect(css).toMatch(/#view\{[^}]*container-type:size/);
    const landscape = css.slice(css.indexOf("@container (min-aspect-ratio:1/1){"));
    expect(landscape.slice(0, landscape.indexOf("}\n}"))).not.toContain("-portrait.webp");
  });

  it("preload media pairs the shape guess with the system colour scheme, the landscape one as its complement", () => {
    const tall = posterPreloadMedia("day", "portrait"), wide = posterPreloadMedia("night", "landscape");
    expect(tall.startsWith("(prefers-color-scheme: light) and ((")).toBe(true);
    expect(wide.startsWith("(prefers-color-scheme: dark) and (not ((")).toBe(true);
    expect(wide).toContain(tall.slice("(prefers-color-scheme: light) and ".length));
  });
});
