import { describe, expect, it } from "vitest";
import { breadcrumbJsonLd, eventJsonLd, localBusinessJsonLd, raceWeekJsonLd, serializeJsonLd } from "@/content/structured-data";
import { SEED } from "@/content/seed";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ld = localBusinessJsonLd(SEED.settings, "https://bisaat.club") as Record<string, any>;

describe("localBusinessJsonLd", () => {
  it("describes the business", () => {
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@type"]).toBe("LocalBusiness");
    expect(ld.name).toBe("Bisaat Club");
    expect(ld.url).toBe("https://bisaat.club");
    expect(ld.telephone).toBe("+919945205694");
    expect(ld.sameAs).toContain("https://instagram.com/bisaatclub");
  });
  it("has a postal address", () => {
    expect(ld.address["@type"]).toBe("PostalAddress");
    expect(ld.address.streetAddress).toBe("5th Floor, Gold Mani Business Center, 39/1, Coles Road");
    expect(ld.address.addressLocality).toBe("Bangalore");
    expect(ld.address.addressRegion).toBe("Karnataka");
    expect(ld.address.addressCountry).toBe("IN");
    expect(ld.address.postalCode).toBe("560005");
  });
  it("has opening hours for seven days", () => {
    const spec = ld.openingHoursSpecification;
    expect(spec.opens).toBe("11:00");
    expect(spec.closes).toBe("23:00");
    expect(spec.dayOfWeek).toHaveLength(7);
  });
  it("escapes < when serialised", () => {
    const s = serializeJsonLd({ a: "</script><b>" });
    expect(s).not.toContain("<");
    expect(s).toContain("\\u003c/script>");
    expect(JSON.parse(s).a).toBe("</script><b>");
  });
  it("gives a price range, payment, landmark and map", () => {
    expect(ld.priceRange).toBe("₹₹");
    expect(ld.paymentAccepted).toBe(SEED.settings.paymentMethods.join(", "));
    expect(ld.address.description).toBe(SEED.settings.address.landmark);
    expect(ld.hasMap).toBe(SEED.settings.mapsUrl);
  });
  it("has the club's coordinates", () => {
    expect(ld.geo).toEqual({ "@type": "GeoCoordinates", latitude: 12.9954352, longitude: 77.6142372 });
  });
  it("includes geo and the business profile only when set", () => {
    const { geo: _geo, ...noGeo } = SEED.settings;
    void _geo;
    expect("geo" in localBusinessJsonLd(noGeo, "https://bisaat.club")).toBe(false);
    const s = { ...SEED.settings, geo: { latitude: 12.99, longitude: 77.61 }, businessProfileUrl: "https://g.page/bisaat" };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = localBusinessJsonLd(s, "https://bisaat.club") as Record<string, any>;
    expect(w.geo).toEqual({ "@type": "GeoCoordinates", latitude: 12.99, longitude: 77.61 });
    expect(w.sameAs).toContain("https://g.page/bisaat");
  });
});

describe("eventJsonLd", () => {
  const event = {
    id: "e1", title: "Chess night", description: "Bring a friend.", startsAt: "2026-12-20T18:00:00+05:30",
    endsAt: "2026-12-20T21:00:00+05:30", price: "", bookingUrl: "https://example.com/book", published: true,
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const e = eventJsonLd(event as any, SEED.settings, "https://bisaat.club") as Record<string, any>;
  it("keeps the dates and describes an offline event", () => {
    expect(e["@type"]).toBe("Event");
    expect(e.startDate).toBe(event.startsAt);
    expect(e.endDate).toBe(event.endsAt);
    expect(e.eventStatus).toBe("https://schema.org/EventScheduled");
    expect(e.eventAttendanceMode).toBe("https://schema.org/OfflineEventAttendanceMode");
    expect(e.location.name).toBe("Bisaat Club");
    expect(e.organizer.name).toBe("Bisaat Club");
    expect("offers" in e).toBe(false);
    expect(e.url).toBe("https://example.com/book");
  });
  it("falls back to the events page for a non-https booking link", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const f = eventJsonLd({ ...event, bookingUrl: "/book" } as any, SEED.settings, "https://bisaat.club") as Record<string, any>;
    expect(f.url).toBe("https://bisaat.club/events");
  });
});

describe("raceWeekJsonLd", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = raceWeekJsonLd(SEED.settings, "https://bisaat.club") as Record<string, any>;
  it("is a weekly offline event booked on WhatsApp", () => {
    expect(r["@type"]).toBe("Event");
    expect(r.name).toBe("Race Week");
    expect(r.eventSchedule.repeatFrequency).toBe("P1W");
    expect(r.eventSchedule.byDay).toBe("https://schema.org/Sunday");
    expect(r.eventAttendanceMode).toBe("https://schema.org/OfflineEventAttendanceMode");
    expect(r.offers.price).toBe(0);
    expect(r.offers.priceCurrency).toBe("INR");
    expect(r.offers.url).toBe("https://wa.me/919945205694");
    expect(r.url).toBe("https://bisaat.club/race-week");
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers items from 1 with absolute URLs", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b = breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Prices", path: "/prices" }], "https://bisaat.club") as Record<string, any>;
    expect(b["@type"]).toBe("BreadcrumbList");
    expect(b.itemListElement.map((i: { position: number }) => i.position)).toEqual([1, 2]);
    expect(b.itemListElement[1].item).toBe("https://bisaat.club/prices");
  });
});
