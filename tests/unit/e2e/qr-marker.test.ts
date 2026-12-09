import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The e2e global setup and teardown put a test UPI QR in public/pay/ and must never delete a real one.
describe("e2e test QR marker", () => {
  let dir: string;
  let setup: typeof import("../../e2e/book-setup");
  let teardown: () => Promise<void>;
  const qr = () => path.join(dir, "public/pay/upi-qr.png");
  const marker = () => path.join(dir, ".data/e2e-test-qr");
  const realQr = () => {
    mkdirSync(path.dirname(qr()), { recursive: true });
    writeFileSync(qr(), "the owner's real QR");
  };

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bisaat-qr-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    // No database work in these tests
    vi.stubEnv("MONGODB_URI_BOOKINGS", "");
    vi.stubEnv("MONGODB_DB", "");
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    vi.resetModules();
    setup = await import("../../e2e/book-setup");
    teardown = (await import("../../e2e/book-teardown")).default;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it("writes a test QR and its hash, and teardown removes both", async () => {
    await setup.default();
    expect(existsSync(qr())).toBe(true);
    expect(readFileSync(marker(), "utf8")).toBe(setup.fileHash(qr()));
    await teardown();
    expect(existsSync(qr())).toBe(false);
    expect(existsSync(marker())).toBe(false);
  });

  it("leaves a QR it did not write alone", async () => {
    realQr();
    await setup.default();
    expect(existsSync(marker())).toBe(false);
    await teardown();
    expect(readFileSync(qr(), "utf8")).toBe("the owner's real QR");
  });

  it("removes a stale marker when a real QR is in place, so teardown keeps the QR", async () => {
    realQr();
    mkdirSync(path.dirname(marker()), { recursive: true });
    for (const stale of ["", "0".repeat(64)]) {
      writeFileSync(marker(), stale);
      await setup.default();
      expect(existsSync(marker())).toBe(false);
      writeFileSync(marker(), stale);
      await teardown();
      expect(readFileSync(qr(), "utf8")).toBe("the owner's real QR");
      expect(existsSync(marker())).toBe(false);
    }
  });

  it("keeps a QR that replaced the test QR during the run", async () => {
    await setup.default();
    writeFileSync(qr(), "the owner's real QR");
    await teardown();
    expect(readFileSync(qr(), "utf8")).toBe("the owner's real QR");
    expect(existsSync(marker())).toBe(false);
  });

  it("keeps the marker of its own test QR left by an interrupted run, so the next teardown cleans up", async () => {
    await setup.default();
    await setup.default();
    expect(setup.isOurTestQr()).toBe(true);
    await teardown();
    expect(existsSync(qr())).toBe(false);
  });
});
