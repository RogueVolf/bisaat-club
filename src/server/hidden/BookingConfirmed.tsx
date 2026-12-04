import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { HoursAndAddress } from "@/components/blocks/HoursAndAddress";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import type { Settings } from "@/content/schema";

/**
 * Temporary booking confirmation page, served by the [slug] route at an unguessable slug.
 *
 * It lives here, not in its own app/ folder, on purpose: Next lists every sibling route folder name in the
 * data it sends with each [slug] page, so a folder would publish the path. The slug comes from the server-only
 * env var BOOKING_CONFIRMED_SLUG, so it is never in the code (the repository is public). Unset or invalid, the
 * page is off and its path 404s like any unknown slug. The page is not linked anywhere, not in the sitemap,
 * asks search engines not to index it, and is deliberately not listed in robots.txt (which is public).
 * Remove it once real bookings (phase 3) exist.
 */
const SLUG_PATTERN = /^[a-z0-9-]{16,80}$/;

/** The configured slug, or null when the page is off (env var unset or not 16 to 80 of a-z, 0-9 and "-"). */
function configuredSlug(): string | null {
  const slug = process.env.BOOKING_CONFIRMED_SLUG?.trim() ?? "";
  return SLUG_PATTERN.test(slug) ? slug : null;
}

/** Whether a [slug] request is for the hidden page. Always false while the page is off. */
export function isBookingConfirmedSlug(slug: string): boolean {
  const configured = configuredSlug();
  return configured !== null && slug === configured;
}

const TITLE = "Booking confirmed · Bisaat Club";
const DESCRIPTION = "Your Bisaat Club booking is confirmed.";

export const bookingConfirmedMetadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false, nocache: true },
  // No url: the path is the secret, and it is already in the address bar of anyone who shares it.
  openGraph: { type: "website", siteName: "Bisaat Club", locale: "en_IN", title: TITLE, description: DESCRIPTION },
};

/** The Open Graph card headline for the hidden page. */
export const BOOKING_CONFIRMED_HEADING = "You're booked.";

export function BookingConfirmed({ settings }: { settings: Settings }) {
  return (
    <div id="inner">
      <Header settings={settings} home={false} />
      <main id="page">
        <p className="opens">Booking confirmed</p>
        <h1>You&apos;re booked.</h1>
        <p>Thanks for booking with Bisaat Club. We&apos;ll see you soon.</p>
        <h2>Before you come</h2>
        <ul>
          <li>Please arrive at least 15 minutes before your slot.</li>
          <li>Pay at the club: {settings.paymentMethods.join(" or ")}.</li>
          <li>Under-18s are welcome with an adult guardian.</li>
          <li>Packaged food and drinks are sold at the club. No outside food, please.</li>
        </ul>
        <HoursAndAddress settings={settings} />
        <p>
          The full house rules are on the <Link href="/visit">visit page</Link>.
        </p>
        <Link className="cta" href="/">
          Back to the floor
        </Link>
      </main>
      <Footer settings={settings} />
    </div>
  );
}
