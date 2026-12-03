import type { PriceItem, Settings, SiteEvent } from "./schema";

function postalAddress(settings: Settings): object {
  const a = settings.address;
  return {
    "@type": "PostalAddress",
    streetAddress: `${a.line1}, ${a.street}`,
    addressLocality: a.city,
    addressRegion: a.region,
    ...(a.postalCode ? { postalCode: a.postalCode } : {}),
    addressCountry: a.country,
  };
}

/** "₹300–₹650" over the non-null hourly rates, or null when there are none. */
function priceRange(prices: PriceItem[]): string | null {
  const rates = prices
    .filter((p) => p.unit === "hour")
    .flatMap((p) => [p.weekdayRate, p.weekendRate])
    .filter((r): r is number => r !== null);
  return rates.length ? `₹${Math.min(...rates)}–₹${Math.max(...rates)}` : null;
}

export function localBusinessJsonLd(settings: Settings, siteUrl: string, prices: PriceItem[]): object {
  const range = priceRange(prices);
  return {
    "@context": "https://schema.org",
    "@type": "EntertainmentBusiness",
    name: "Bisaat Club",
    url: siteUrl,
    telephone: settings.whatsapp,
    address: { ...postalAddress(settings), description: settings.address.landmark },
    hasMap: settings.mapsUrl,
    paymentAccepted: settings.paymentMethods.join(", "),
    ...(range ? { priceRange: range } : {}),
    ...(settings.geo ? { geo: { "@type": "GeoCoordinates", ...settings.geo } } : {}),
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: settings.hours.days,
      opens: settings.hours.opens,
      closes: settings.hours.closes,
    },
    sameAs: [
      `https://www.instagram.com/${settings.instagram}`,
      ...(settings.businessProfileUrl ? [settings.businessProfileUrl] : []),
    ],
  };
}

export function eventJsonLd(event: SiteEvent, settings: Settings, siteUrl: string): object {
  const base = siteUrl.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description,
    startDate: event.startsAt,
    endDate: event.endsAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: "Bisaat Club", address: postalAddress(settings) },
    organizer: { "@type": "Organization", name: "Bisaat Club", url: base },
    url: event.bookingUrl?.startsWith("https://") ? event.bookingUrl : `${base}/events`,
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[], siteUrl: string): object {
  const base = siteUrl.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${base}${it.path}`,
    })),
  };
}

/** JSON for an inline <script>: `<` is escaped so content can never close the tag. */
export function serializeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}
