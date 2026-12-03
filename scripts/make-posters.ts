/**
 * Room posters: a still of every zone, day and night, in two shapes, shown behind the canvas until the
 * live view draws (see src/walkthrough/posters.ts for the shapes and globals.css for how one is picked).
 *
 *   npm run posters [baseUrl]
 *
 * Without a URL it serves the production build (`npm run build` first) on port 3200, or uses a server
 * already listening there. For each poster it opens /#<zone>-<mode> in Chromium with software WebGL
 * (swiftshader), makes #view the whole window at the capture size with the header, card, hotspots and
 * hint hidden, waits for the canvas-ready marker and the sign texture, screenshots #view and writes
 * public/posters/<zone>-<mode>-<shape>.webp at the highest WebP quality that keeps it under 40 KB.
 *
 * Rerun it after changing the room (src/scene) or the zones' camera poses (seed / database content).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { SEED } from "../src/content/seed";
import { POSTER_MODES, POSTER_SHAPES, posterPath, type PosterShape } from "../src/walkthrough/posters";

const MAX_BYTES = 40 * 1024;
const PORT = 3200;
const OUT = path.resolve(__dirname, "../public");

/* Only the room: no header, card, hotspots, hint or old poster behind the canvas, and #view fills the window */
const CAPTURE_CSS = `
  #top, #sheet, .spot, #hint { display: none !important; }
  #stage { grid-template: "view" minmax(0, 1fr) / minmax(0, 1fr) !important; }
  #view::before { display: none !important; }
  #gl { transition: none !important; }
`;

async function up(url: string) {
  try { return (await fetch(url, { redirect: "manual" })).status < 500; } catch { return false; }
}

async function serve(): Promise<{ base: string; server: ChildProcess | null }> {
  const base = `http://localhost:${PORT}`;
  if (await up(base)) { console.log(`Using the server already on ${base}`); return { base, server: null }; }
  console.log(`Starting the production build on ${base}`);
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { stdio: "inherit" });
  for (let i = 0; i < 120; i++) {
    if (await up(base)) return { base, server };
    if (server.exitCode !== null) throw new Error("next start exited; run `npm run build` first");
    await new Promise((r) => setTimeout(r, 500));
  }
  server.kill();
  throw new Error("the production server did not start");
}

async function encode(png: Buffer): Promise<{ webp: Buffer; quality: number }> {
  for (let quality = 82; quality >= 30; quality -= 4) {
    const webp = await sharp(png).webp({ quality, effort: 6 }).toBuffer();
    if (webp.length <= MAX_BYTES) return { webp, quality };
  }
  throw new Error("a poster does not fit in 40 KB even at quality 30");
}

async function main() {
  const arg = process.argv[2];
  const { base, server } = arg ? { base: arg.replace(/\/$/, ""), server: null } : await serve();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  mkdirSync(path.join(OUT, "posters"), { recursive: true });
  try {
    for (const shape of Object.keys(POSTER_SHAPES) as PosterShape[]) {
      const { width, height, scale } = POSTER_SHAPES[shape];
      // bypassCSP: the capture stylesheet is an inline <style>, which the site's nonce CSP would block
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, bypassCSP: true, reducedMotion: "reduce" });
      for (const zone of SEED.zones.map((z) => z.id)) {
        for (const mode of POSTER_MODES) {
          const page = await ctx.newPage();
          await page.goto(`${base}/#${zone}-${mode}`, { waitUntil: "networkidle" });
          await page.addStyleTag({ content: CAPTURE_CSS });
          const nogl = await page.locator("#nogl").isVisible();
          if (nogl) throw new Error("WebGL is not available in this Chromium");
          await page.waitForSelector("#gl[data-ready]");
          const box = await page.locator("#view").boundingBox();
          if (!box || Math.round(box.width) !== width || Math.round(box.height) !== height) {
            throw new Error(`#view is ${box?.width}x${box?.height}, expected ${width}x${height}`);
          }
          // The resize redraw and the sign texture (it arrives after the first frame) need a moment
          await page.waitForTimeout(1200);
          const png = await page.locator("#view").screenshot({ type: "png", animations: "disabled" });
          const { webp, quality } = await encode(png);
          const rel = posterPath(zone, mode, shape);
          writeFileSync(path.join(OUT, rel), webp);
          console.log(`${rel.padEnd(36)} ${width * scale}x${height * scale}  q${quality}  ${webp.length} B`);
          await page.close();
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    server?.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
