import { describe, expect, it } from "vitest";
import { isSameOrigin } from "@/server/http/same-origin";

const SITE = "https://bisaat.club";
const post = (headers: Record<string, string> = {}) =>
  new Request("https://bisaat.club/api/book/hold", { method: "POST", headers });

describe("isSameOrigin", () => {
  it("passes when Origin is the site origin", () => {
    expect(isSameOrigin(post({ origin: "https://bisaat.club" }), SITE)).toBe(true);
    expect(isSameOrigin(post({ origin: "https://bisaat.club" }), "https://bisaat.club/")).toBe(true);
    expect(isSameOrigin(post({ origin: "http://localhost:3200" }), "http://localhost:3200")).toBe(true);
  });

  it("fails when Origin is missing", () => {
    expect(isSameOrigin(post(), SITE)).toBe(false);
    expect(isSameOrigin(post({ referer: "https://bisaat.club/book" }), SITE)).toBe(false);
  });

  it("fails for any other origin", () => {
    for (const origin of [
      "https://evil.example",
      "http://bisaat.club",
      "https://bisaat.club:8443",
      "https://www.bisaat.club",
      "https://bisaat.club.evil.example",
      "null",
      "",
      "https://bisaat.club/",
    ]) {
      expect(isSameOrigin(post({ origin }), SITE), origin).toBe(false);
    }
  });

  it("fails when the site origin is not a URL", () => {
    expect(isSameOrigin(post({ origin: "https://bisaat.club" }), "not a url")).toBe(false);
  });
});
