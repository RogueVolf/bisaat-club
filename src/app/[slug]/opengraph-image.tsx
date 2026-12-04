import { notFound } from "next/navigation";
import { formatOpensLabel, isOpen } from "@/content/format";
import { PAGE_SLUGS } from "@/content/pages";
import { SEED } from "@/content/seed";
import { getSiteContent, pageFor } from "@/server/content/repository";
import { BOOKING_CONFIRMED_HEADING, isBookingConfirmedSlug } from "@/server/hidden/BookingConfirmed";
import { OG_SIZE, ogImage } from "@/server/og";

export const alt = "Bisaat Club";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 60;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const hidden = isBookingConfirmedSlug(slug);
  if (!hidden && !(PAGE_SLUGS as readonly string[]).includes(slug)) notFound();
  const content = await getSiteContent()
    .then((r) => r.content)
    .catch(() => SEED);
  const { settings } = content;
  const opens = isOpen(settings.openingAt, Date.now())
    ? `${settings.openLabel} · ${settings.hoursText}`
    : formatOpensLabel(settings.openingAt, settings.timezone);
  // The hidden page gets the homepage card style with a generic headline: nothing about the booking.
  if (hidden) return ogImage(opens, BOOKING_CONFIRMED_HEADING);
  const page = pageFor(content, slug as (typeof PAGE_SLUGS)[number]);
  return ogImage(opens, page.heading, page.heading.length > 24 ? 72 : 96);
}
