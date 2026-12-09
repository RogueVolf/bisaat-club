import { afterEach, describe, expect, it, vi } from "vitest";
import { localStandInsAllowed } from "@/server/bookings/standins";

describe("localStandInsAllowed", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is on outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("BOOKINGS_LOCAL_STANDINS", "");
    expect(localStandInsAllowed()).toBe(true);
  });

  it("is off in production unless a local build opts in", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("BOOKINGS_LOCAL_STANDINS", "");
    expect(localStandInsAllowed()).toBe(false);
    vi.stubEnv("BOOKINGS_LOCAL_STANDINS", "1");
    expect(localStandInsAllowed()).toBe(true);
  });

  it("is never on for a Vercel production deployment", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("BOOKINGS_LOCAL_STANDINS", "1");
    expect(localStandInsAllowed()).toBe(false);
  });

  it("is never on for any Vercel deployment, even one that only sets VERCEL_ENV", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BOOKINGS_LOCAL_STANDINS", "1");
    for (const env of ["production", "preview", "development"]) {
      vi.stubEnv("VERCEL_ENV", env);
      expect(localStandInsAllowed()).toBe(false);
    }
  });
});
