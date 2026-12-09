import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ipKey, newRef, newToken, upiRefHash } from "@/server/bookings/crypto";
import { resetEncryptionKeys } from "@/server/crypto/field-encryption";

const key = () => randomBytes(32).toString("base64");
const useKey = (k: string) => {
  vi.stubEnv("DATA_ENCRYPTION_KEY", k);
  resetEncryptionKeys();
};

describe("bookings crypto", () => {
  beforeEach(() => useKey(key()));
  afterEach(() => {
    vi.unstubAllEnvs();
    resetEncryptionKeys();
  });

  it("upiRefHash is stable for one key, hex SHA-256 sized, and never the plaintext", () => {
    const h = upiRefHash("412345678901");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(upiRefHash("412345678901")).toBe(h);
    expect(upiRefHash("412345678902")).not.toBe(h);
    expect(h).not.toContain("412345678901");
  });

  it("upiRefHash differs per key", () => {
    const a = upiRefHash("412345678901");
    useKey(key());
    expect(upiRefHash("412345678901")).not.toBe(a);
  });

  it("ipKey is a stable hex HMAC that differs from the upiRef hash of the same input", () => {
    const k = ipKey("203.0.113.7");
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(ipKey("203.0.113.7")).toBe(k);
    expect(ipKey("203.0.113.8")).not.toBe(k);
    expect(upiRefHash("203.0.113.7")).not.toBe(k);
  });

  it("fails closed without a key", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    resetEncryptionKeys();
    expect(() => upiRefHash("412345678901")).toThrow("DATA_ENCRYPTION_KEY");
  });

  it("newRef is BC- plus 4 unambiguous characters", () => {
    const refs = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const r = newRef();
      expect(r).toMatch(/^BC-[2-9A-HJ-NP-Z]{4}$/);
      refs.add(r);
    }
    expect(refs.size).toBeGreaterThan(400);
  });

  it("newToken is 128-bit base64url", () => {
    const t = newToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(Buffer.from(t, "base64url")).toHaveLength(16);
    expect(newToken()).not.toBe(t);
  });
});
