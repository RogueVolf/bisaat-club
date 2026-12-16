import { BAITHAK } from "./baithak";
import { RACE_WEEK } from "./race-week";
import type { Settings, SiteEvent } from "./schema";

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

/** The home page's LocalBusiness: name, address, phone and hours exactly as every page shows them. */
export function localBusinessJsonLd(settings: Settings, siteUrl: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: "Bisaat Club",
    url: siteUrl,
    telephone: settings.whatsapp,
    address: { ...postalAddress(settings), description: settings.address.landmark },
    hasMap: settings.mapsUrl,
    paymentAccepted: settings.paymentMethods.join(", "),
    priceRange: "₹₹",
    ...(settings.geo ? { geo: { "@type": "GeoCoordinates", ...settings.geo } } : {}),
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: settings.hours.days,
      opens: settings.hours.opens,
      closes: settings.hours.closes,
    },
    sameAs: [
      `https://instagram.com/${settings.instagram}`,
      ...(settings.businessProfileUrl ? [settings.businessProfileUrl] : []),
    ],
  };
}

/** The first Bisaat Baithak, Thursday 17 December 2026, as an Event (the series repeats weekly). */
export function baithakJsonLd(settings: Settings, siteUrl: string): object {
  const base = siteUrl.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: BAITHAK.name,
    description: "Our weekly game night. Come alone or bring friends. We'll find you a table and teach you the game.",
    startDate: BAITHAK.firstStart,
    endDate: BAITHAK.firstEnd,
    eventSchedule: { "@type": "Schedule", repeatFrequency: "P1W", byDay: "https://schema.org/Thursday", startTime: "19:00", endTime: "22:00" },
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    maximumAttendeeCapacity: BAITHAK.seats,
    location: { "@type": "Place", name: "Bisaat Club", address: postalAddress(settings) },
    organizer: { "@type": "Organization", name: "Bisaat Club", url: base },
    offers: {
      "@type": "Offer",
      price: BAITHAK.priceInr,
      priceCurrency: "INR",
      url: `https://wa.me/${settings.whatsapp.slice(1)}`,
      availability: "https://schema.org/InStock",
    },
    url: `${base}/baithak`,
  };
}

/** Race Week, the weekly sim-racing leaderboard, as an Event (the series repeats weekly, ending Sunday). */
export function raceWeekJsonLd(settings: Settings, siteUrl: string): object {
  const base = siteUrl.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: RACE_WEEK.name,
    description: "Our weekly sim-racing leaderboard. Set the fastest lap of the week and the quickest driver wins a free hour.",
    startDate: RACE_WEEK.thisWeekStart,
    endDate: RACE_WEEK.thisWeekEnd,
    eventSchedule: { "@type": "Schedule", repeatFrequency: "P1W", byDay: "https://schema.org/Sunday", endTime: "22:00" },
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: "Bisaat Club", address: postalAddress(settings) },
    organizer: { "@type": "Organization", name: "Bisaat Club", url: base },
    offers: {
      "@type": "Offer",
      price: 0,
      priceCurrency: "INR",
      url: `https://wa.me/${settings.whatsapp.slice(1)}`,
      availability: "https://schema.org/InStock",
    },
    url: `${base}/race-week`,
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
