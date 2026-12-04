import { afterEach, describe, expect, it, vi } from "vitest";
import { isBookingConfirmedSlug } from "@/server/hidden/BookingConfirmed";

const SLUG = "booking-confirmed-unit-test";

describe("isBookingConfirmedSlug", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("matches only the configured slug, exactly", () => {
    vi.stubEnv("BOOKING_CONFIRMED_SLUG", SLUG);
    expect(isBookingConfirmedSlug(SLUG)).toBe(true);
    expect(isBookingConfirmedSlug(SLUG.toUpperCase())).toBe(false);
    expect(isBookingConfirmedSlug(`${SLUG}x`)).toBe(false);
    expect(isBookingConfirmedSlug("prices")).toBe(false);
    expect(isBookingConfirmedSlug("")).toBe(false);
  });

  it("trims the configured value", () => {
    vi.stubEnv("BOOKING_CONFIRMED_SLUG", `  ${SLUG}\n`);
    expect(isBookingConfirmedSlug(SLUG)).toBe(true);
  });

  it("is off when the variable is unset or empty", () => {
    vi.stubEnv("BOOKING_CONFIRMED_SLUG", undefined);
    expect(isBookingConfirmedSlug("")).toBe(false);
    expect(isBookingConfirmedSlug("undefined")).toBe(false);
    vi.stubEnv("BOOKING_CONFIRMED_SLUG", "");
    expect(isBookingConfirmedSlug("")).toBe(false);
  });

  it.each([
    ["too short", "short-slug-15ch"],
    ["too long", "a".repeat(81)],
    ["uppercase", "Booking-Confirmed-Unit"],
    ["a slash", "booking/confirmed-unit"],
    ["a dot", "booking.confirmed-unit"],
    ["an inner space", "booking confirmed-unit"],
  ])("is off when the value has %s", (_, value) => {
    vi.stubEnv("BOOKING_CONFIRMED_SLUG", value);
    expect(isBookingConfirmedSlug(value)).toBe(false);
  });

  it("accepts the 16 and 80 character bounds", () => {
    for (const value of ["a".repeat(16), "a".repeat(80)]) {
      vi.stubEnv("BOOKING_CONFIRMED_SLUG", value);
      expect(isBookingConfirmedSlug(value)).toBe(true);
    }
  });
});
