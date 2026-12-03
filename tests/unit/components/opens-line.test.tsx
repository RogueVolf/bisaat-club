import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OpensLine } from "@/components/OpensLine";
import { SEED } from "@/content/seed";

const at = (iso: string) => renderToStaticMarkup(<OpensLine settings={SEED.settings} now={Date.parse(iso)} />);

describe("OpensLine", () => {
  it("shows the opening date before opening", () => {
    expect(at("2026-11-27T12:00:00+05:30")).toContain("Opens Sat 12 Dec");
  });
  it("shows nothing once open", () => {
    expect(at("2026-12-12T09:00:00+05:30")).toBe("");
  });
});
