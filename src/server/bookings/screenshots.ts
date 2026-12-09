import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import sharp from "sharp";
import { ConfigError } from "@/server/errors";
import { localStandInsAllowed } from "./standins";

/**
 * Payment screenshots: checked and re-encoded with sharp, then kept in private Vercel Blob (never a public URL;
 * the admin route streams them). A store connected to the Vercel project sets BLOB_STORE_ID and the SDK signs in
 * with the deployment's OIDC token; an older store sets BLOB_READ_WRITE_TOKEN; either works. Without both, outside
 * production they go to .data/screenshots/ instead (git-ignored); in production screenshotsConfigured() is false.
 */

export class InvalidImageError extends Error {
  constructor(message = "The upload is not a JPEG, PNG or WebP image of up to 4 MB") {
    super(message);
    this.name = "InvalidImageError";
  }
}

export const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024;
const MAX_SIDE = 2000;
// A 4 MB PNG can still decode to a huge bitmap; no phone screenshot comes near this
const MAX_INPUT_PIXELS = 40_000_000;
const FORMATS = new Set(["jpeg", "png", "webp"]);

/** Decodes and checks the upload, turns it upright by its EXIF orientation, and re-encodes it as WebP. */
export async function normalizeScreenshot(buf: Buffer): Promise<Buffer> {
  if (buf.length === 0 || buf.length > MAX_SCREENSHOT_BYTES) throw new InvalidImageError();
  const image = () => sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" });
  try {
    const { format } = await image().metadata();
    if (!format || !FORMATS.has(format)) throw new InvalidImageError();
    // Metadata is not copied unless asked for, so EXIF and the rest are dropped here
    return await image()
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (err) {
    if (err instanceof InvalidImageError) throw err;
    throw new InvalidImageError();
  }
}

const LOCAL_DIR = ".data/screenshots";
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const BLOB_PATH = /^screenshots\/([A-Za-z0-9_-]{1,64})\.webp$/;
const LOCAL_PATH = /^\.data\/screenshots\/([A-Za-z0-9_-]{1,64})\.webp$/;

const blobConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim() || process.env.BLOB_STORE_ID?.trim());
const localAllowed = localStandInsAllowed;
const localFile = (id: string) => path.join(process.cwd(), LOCAL_DIR, `${id}.webp`);

/** Whether screenshots can be stored: a connected Blob store, or the local stand-in outside production. */
export function screenshotsConfigured(): boolean {
  return blobConfigured() || localAllowed();
}

/** Stores the WebP for a booking, replacing any earlier one, and returns the path to keep on the booking. */
export async function putScreenshot(bookingId: string, webp: Buffer): Promise<string> {
  if (!ID.test(bookingId)) throw new Error("Invalid booking id for a screenshot");
  if (blobConfigured()) {
    const result = await put(`screenshots/${bookingId}.webp`, webp, {
      access: "private",
      contentType: "image/webp",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return result.pathname;
  }
  if (!localAllowed()) throw new ConfigError("No Blob store is connected (BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN)");
  await mkdir(path.join(process.cwd(), LOCAL_DIR), { recursive: true });
  await writeFile(localFile(bookingId), webp);
  return `${LOCAL_DIR}/${bookingId}.webp`;
}

/** The stored screenshot, or null when it is gone or the path is not one of ours. */
export async function getScreenshot(
  storedPath: string,
): Promise<{ body: ReadableStream | Buffer; contentType: "image/webp" } | null> {
  const local = LOCAL_PATH.exec(storedPath);
  if (local) {
    if (!localAllowed()) return null;
    try {
      return { body: await readFile(localFile(local[1])), contentType: "image/webp" };
    } catch {
      return null;
    }
  }
  if (!BLOB_PATH.test(storedPath) || !blobConfigured()) return null;
  // Straight from storage, not the CDN cache, so a replaced or deleted screenshot is never served stale
  const result = await get(storedPath, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return null;
  return { body: result.stream, contentType: "image/webp" };
}

/** Deletes a stored screenshot. Deleting one that is already gone is not an error. */
export async function deleteScreenshot(storedPath: string): Promise<void> {
  const local = LOCAL_PATH.exec(storedPath);
  if (local) {
    await rm(localFile(local[1]), { force: true });
    return;
  }
  if (!BLOB_PATH.test(storedPath)) throw new Error("Not a screenshot path");
  if (!blobConfigured()) throw new ConfigError("No Blob store is connected (BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN)");
  await del(storedPath);
}
