import { randomBytes } from "node:crypto";
import { access } from "node:fs/promises";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InvalidImageError, deleteScreenshot, getScreenshot, normalizeScreenshot, putScreenshot, screenshotsConfigured,
} from "@/server/bookings/screenshots";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 60, b: 40 } } });

async function readAll(body: ReadableStream | Buffer): Promise<Buffer> {
  if (Buffer.isBuffer(body)) return body;
  const chunks: Uint8Array[] = [];
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) chunks.push(chunk);
  return Buffer.concat(chunks);
}

describe("normalizeScreenshot", () => {
  it("rejects a text file", async () => {
    await expect(normalizeScreenshot(Buffer.from("not an image at all\n"))).rejects.toBeInstanceOf(InvalidImageError);
  });

  it("rejects an input over 4 MB before decoding it", async () => {
    const png = await solid(10, 10).png().toBuffer();
    const big = Buffer.concat([png, Buffer.alloc(4.5 * 1024 * 1024 - png.length)]);
    await expect(normalizeScreenshot(big)).rejects.toBeInstanceOf(InvalidImageError);
  });

  it("rejects a decodable image that is not JPEG, PNG or WebP", async () => {
    const gif = await solid(10, 10).gif().toBuffer();
    await expect(normalizeScreenshot(gif)).rejects.toBeInstanceOf(InvalidImageError);
  });

  it("re-encodes a JPEG as WebP, rotated upright, with no EXIF", async () => {
    // 40x20 stored, EXIF orientation 6 (rotate 90° clockwise to view): upright it is 20x40
    const jpeg = await solid(40, 20)
      .jpeg()
      .withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "fixture", Artist: "nobody" } } })
      .toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();

    const out = await normalizeScreenshot(jpeg);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect([meta.width, meta.height]).toEqual([20, 40]);
  });

  it("scales the long side down to 2000 px and leaves smaller images alone", async () => {
    const wide = await normalizeScreenshot(await solid(3000, 1200).png().toBuffer());
    const wideMeta = await sharp(wide).metadata();
    expect([wideMeta.width, wideMeta.height]).toEqual([2000, 800]);

    const small = await normalizeScreenshot(await solid(600, 1300).webp().toBuffer());
    const smallMeta = await sharp(small).metadata();
    expect([smallMeta.width, smallMeta.height]).toEqual([600, 1300]);
  });
});

describe("screenshot storage (local stand-in)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is configured outside production without a Blob token", () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    expect(screenshotsConfigured()).toBe(true);
  });

  it("is not configured in production without a Blob token, and refuses to store", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(screenshotsConfigured()).toBe(false);
    await expect(putScreenshot("a".repeat(24), Buffer.from("x"))).rejects.toThrow();
  });

  it("stores, reads and deletes a screenshot under .data/screenshots", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    const id = randomBytes(12).toString("hex");
    const webp = await normalizeScreenshot(await solid(30, 30).png().toBuffer());

    const path = await putScreenshot(id, webp);
    expect(path).toContain(`screenshots/${id}.webp`);

    const got = await getScreenshot(path);
    expect(got?.contentType).toBe("image/webp");
    expect((await readAll(got!.body)).equals(webp)).toBe(true);

    await deleteScreenshot(path);
    expect(await getScreenshot(path)).toBeNull();
    await expect(access(`.data/screenshots/${id}.webp`)).rejects.toThrow();
    // deleting again is fine: the retention job may retry
    await deleteScreenshot(path);
  });

  it("refuses a booking id that could escape the folder", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    await expect(putScreenshot("../evil", Buffer.from("x"))).rejects.toThrow();
    expect(await getScreenshot(".data/screenshots/../../package.json")).toBeNull();
  });
});
