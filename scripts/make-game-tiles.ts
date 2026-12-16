/**
 * Placeholder game tiles: one webp per game in src/content/games.ts, written to public/games/<slug>.webp.
 *
 *   npm run games:tiles
 *
 * Each tile is a flat card with the game's name, so the gallery on /third-space has something to show until
 * real photos arrive. Rerun it after adding a game; it overwrites only the slugs it knows, so a real photo
 * already dropped in for a slug is replaced by the placeholder again — drop real photos in AFTER, or remove
 * a slug's line here. See public/games/README.md.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { GAMES } from "../src/content/games";

const SIZE = 240;
const OUT = path.resolve(__dirname, "../public/games");

// A muted, repeating set of card backgrounds so neighbouring tiles differ.
const BGS = ["#1f2a44", "#3a2a4d", "#223b33", "#4d3324", "#2c3a4d", "#43304a", "#2f4038", "#4a2f34"];

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;");

/** Break a name into at most three lines that each fit the tile, by word count. */
function lines(name: string): string[] {
  const words = name.split(" ");
  if (words.length <= 1) return words;
  if (words.length === 2) return words;
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > 14 && line) {
      out.push(line.trim());
      line = w;
    } else {
      line = (line + " " + w).trim();
    }
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}

function svg(name: string, bg: string): string {
  const ls = lines(name);
  const lh = 30;
  const top = SIZE / 2 - ((ls.length - 1) * lh) / 2;
  const tspans = ls
    .map((l, i) => `<tspan x="50%" y="${top + i * lh}">${escape(l)}</tspan>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <rect width="${SIZE}" height="${SIZE}" rx="18" fill="${bg}"/>
  <rect x="10" y="10" width="${SIZE - 20}" height="${SIZE - 20}" rx="12" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2"/>
  <text text-anchor="middle" dominant-baseline="middle" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="600" fill="#f4efe6">${tspans}</text>
</svg>`;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const [i, g] of GAMES.entries()) {
    const buf = await sharp(Buffer.from(svg(g.name, BGS[i % BGS.length])))
      .webp({ quality: 80, effort: 6 })
      .toBuffer();
    writeFileSync(path.join(OUT, `${g.slug}.webp`), buf);
  }
  console.log(`wrote ${GAMES.length} game tiles to public/games`);
}

void main();
