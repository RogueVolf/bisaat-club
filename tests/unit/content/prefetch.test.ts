import { describe, expect, it } from "vitest";
import { shouldPrefetch } from "@/content/prefetch";

describe("shouldPrefetch", () => {
  it("skips prefetching when the visitor asked to save data", () => {
    expect(shouldPrefetch({ saveData: true })).toBe(false);
    expect(shouldPrefetch({ saveData: true, effectiveType: "4g" })).toBe(false);
  });
  it("skips prefetching on 2g and slow-2g", () => {
    expect(shouldPrefetch({ effectiveType: "2g" })).toBe(false);
    expect(shouldPrefetch({ effectiveType: "slow-2g" })).toBe(false);
  });
  it("prefetches on faster connections", () => {
    expect(shouldPrefetch({ effectiveType: "4g" })).toBe(true);
    expect(shouldPrefetch({ effectiveType: "3g", saveData: false })).toBe(true);
  });
  it("prefetches when the browser does not report a connection", () => {
    expect(shouldPrefetch(undefined)).toBe(true);
    expect(shouldPrefetch({})).toBe(true);
  });
});
