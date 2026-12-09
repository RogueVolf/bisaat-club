import { describe, expect, it } from "vitest";
import { SEED } from "@/content/seed";
import { bookingCtaFor } from "@/server/bookings/cta";

const WA = "https://wa.me/919945205694";

describe("bookingCtaFor", () => {
  it("keeps the /book button while online booking is open", () => {
    expect(bookingCtaFor(SEED.settings, true)).toEqual({ href: "/book", label: "Book a slot", external: false });
  });

  it("falls back to WhatsApp for a /book button while it is off", () => {
    expect(bookingCtaFor(SEED.settings, false)).toEqual({ href: WA, label: "Book on WhatsApp", external: true });
  });

  it("leaves an https button alone either way, opening it in a new tab", () => {
    const s = { ...SEED.settings, bookingUrl: "https://example.com/reserve", bookingLabel: "Reserve" };
    for (const open of [true, false]) {
      expect(bookingCtaFor(s, open)).toEqual({ href: "https://example.com/reserve", label: "Reserve", external: true });
    }
  });
});
