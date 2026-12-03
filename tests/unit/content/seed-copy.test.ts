import { describe, expect, it } from "vitest";
import { SEED } from "@/content/seed";
import { PAGE_SLUGS } from "@/content/pages";

const prose = SEED.pages.flatMap((p) => [
  { where: `${p.slug} intro`, text: p.intro },
  ...p.sections.map((s, i) => ({ where: `${p.slug} section ${i}`, text: s.body })),
  ...(p.faq ?? []).map((f, i) => ({ where: `${p.slug} faq ${i}`, text: f.answer })),
]);

describe("seed page copy", () => {
  it("has all seven slugs exactly once", () => {
    expect(SEED.pages.map((p) => p.slug).sort()).toEqual([...PAGE_SLUGS].sort());
  });

  it("keeps descriptions within 160 characters", () => {
    for (const p of SEED.pages) expect(p.description.length, p.slug).toBeLessThanOrEqual(160);
  });

  it("keeps facts out of prose (they render from structured data)", () => {
    for (const { where, text } of prose) {
      expect(text, where).not.toContain("₹");
      expect(text, where).not.toMatch(/\b\d{1,2}(:\d\d)?\s?(AM|PM)\b/i);
      expect(text, where).not.toMatch(/\b\d{1,2}:\d\d\b/);
      expect(text, where).not.toContain("Coles Road");
      expect(text, where).not.toContain("Gold Mani");
      // Payment comes from settings.paymentMethods; the booking channel from settings.bookingLabel.
      expect(text, where).not.toMatch(/\bcards?\b/i);
      expect(text, where).not.toMatch(/whatsapp/i);
    }
  });
});
