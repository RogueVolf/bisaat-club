/**
 * One-off dev tool: import real game-box photos into public/games/<slug>.webp.
 *
 *   PHOTO_DIR="/path/to/photos" npm run games:photos
 *
 * The owner's phone photos live outside the repo, so this is not part of the build or tests. It EXIF-orients
 * each photo, applies a manual rotation for boxes shot on their side, then square-crops to a webp tile.
 * Run `npm run games:tiles` FIRST (placeholders), then this, so real photos overwrite the placeholders.
 *
 * Edit PHOTOS below for a new batch. `rotate` is degrees clockwise applied AFTER EXIF orientation; `position`
 * is the sharp crop focus ("centre" or "attention").
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SIZE = 800;
const DIR = process.env.PHOTO_DIR ?? "/Users/abrar.ahmed/Downloads";
const OUT = path.resolve(__dirname, "../public/games");

type Photo = { slug: string; file: string; rotate?: number; position?: "centre" | "attention" };

const PHOTOS: Photo[] = [
  { slug: "codenames", file: "IMG_20261215_143427 (1).jpg", position: "centre" },
  { slug: "ashta-chamma", file: "IMG20261215141913 (1).jpg", rotate: 90, position: "centre" },
  { slug: "funemployed", file: "IMG20261215142008.jpg", position: "centre" },
  { slug: "battleship", file: "IMG20261215141925.jpg", rotate: 90, position: "centre" },
  { slug: "catan", file: "IMG20261215141946.jpg", rotate: 270, position: "centre" },
  { slug: "cashflow", file: "IMG20261215142146.jpg", rotate: 270, position: "centre" },
  { slug: "azul", file: "IMG20261215142121.jpg", position: "attention" },
  { slug: "dominion", file: "IMG20261215142026.jpg", position: "centre" },
  { slug: "skull", file: "IMG20261215142017.jpg", rotate: 270, position: "centre" },
  { slug: "jigsaw-puzzles", file: "IMG20261215142128.jpg", position: "centre" },
];

async function main() {
  for (const p of PHOTOS) {
    const src = path.join(DIR, p.file);
    if (!existsSync(src)) {
      console.warn(`skip ${p.slug}: not found at ${src}`);
      continue;
    }
    // Pass 1: EXIF auto-orient. Pass 2: manual rotation + square crop, so the two rotations don't interact.
    const oriented = await sharp(readFileSync(src)).rotate().toBuffer();
    await sharp(oriented)
      .rotate(p.rotate ?? 0)
      .resize(SIZE, SIZE, { fit: "cover", position: p.position ?? "centre" })
      .webp({ quality: 82 })
      .toFile(path.join(OUT, `${p.slug}.webp`));
    console.log(`wrote ${p.slug}.webp${p.rotate ? ` (rotated ${p.rotate}°)` : ""}`);
  }
}

void main();
