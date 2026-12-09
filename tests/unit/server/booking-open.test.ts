import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bookingOpen } from "@/server/bookings/open";

describe("bookingOpen", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "bisaat-open-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.stubEnv("MONGODB_URI_BOOKINGS", "mongodb://127.0.0.1:1/x");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("BLOB_STORE_ID", "");
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATA_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    vi.stubEnv("GMAIL_USER", "");
    vi.stubEnv("GMAIL_APP_PASSWORD", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("BOOKINGS_LOCAL_STANDINS", "");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });
  const addQr = () => {
    mkdirSync(path.join(dir, "public/pay"), { recursive: true });
    writeFileSync(path.join(dir, "public/pay/upi-qr.png"), "png");
  };

  it("is off without the QR file", () => {
    expect(bookingOpen()).toBe(false);
  });

  it("is on with the QR file and the bookings database", () => {
    addQr();
    expect(bookingOpen()).toBe(true);
  });

  it("is off without MONGODB_URI_BOOKINGS", () => {
    addQr();
    vi.stubEnv("MONGODB_URI_BOOKINGS", "");
    expect(bookingOpen()).toBe(false);
  });

  it("is off in production without screenshot storage", () => {
    addQr();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BLOB_STORE_ID", "");
    expect(bookingOpen()).toBe(false);
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test");
    expect(bookingOpen()).toBe(true);
  });

  it("accepts a Blob store connected by OIDC (BLOB_STORE_ID, no token)", () => {
    addQr();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BLOB_STORE_ID", "store_test123");
    expect(bookingOpen()).toBe(true);
  });

  it("opens in production without Gmail: email is optional", () => {
    addQr();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test");
    expect(bookingOpen()).toBe(true);
  });

  it("is off without a usable DATA_ENCRYPTION_KEY, and does not throw", () => {
    addQr();
    for (const key of ["", "   ", "not base64!", Buffer.alloc(16, 1).toString("base64")]) {
      vi.stubEnv("DATA_ENCRYPTION_KEY", key);
      expect(() => bookingOpen()).not.toThrow();
      expect(bookingOpen()).toBe(false);
    }
  });
});
