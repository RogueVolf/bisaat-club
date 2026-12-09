import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HoursAndAddress } from "@/components/blocks/HoursAndAddress";
import { DecorHeading } from "@/components/Decor";
import { PageShell } from "@/components/PageShell";
import { stationName } from "@/content/format";
import { formatDate, formatRange } from "@/server/bookings/emails";
import { mailConfigured } from "@/server/bookings/mailer";
import { getByToken } from "@/server/bookings/repository";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const TITLE = "Booking confirmed · Bisaat Club";

export const metadata: Metadata = {
  title: TITLE,
  description: "Your Bisaat Club booking is confirmed.",
  robots: { index: false, follow: false, nocache: true },
  // No url: the token in the path is the only key to the page.
  openGraph: { type: "website", siteName: "Bisaat Club", locale: "en_IN", title: TITLE },
};

/** newToken(): 16 random bytes, base64url. */
const TOKEN = /^[A-Za-z0-9_-]{22}$/;

/**
 * The customer's confirmation page, at an unguessable token. It shows their first name and the slot only, and
 * is never indexed or listed.
 */
export default async function BookingDone({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN.test(token)) notFound();
  const [{ content }, booking] = await Promise.all([
    getSiteContent(),
    getBookingsDb()
      .then((db) => getByToken(db, token))
      .catch(() => "down" as const),
  ]);
  const { settings, prices } = content;
  const wa = `https://wa.me/${settings.whatsapp.slice(1)}`;

  if (booking === "down") {
    return (
      <PageShell settings={settings} cta={false}>
        <h1>Your booking</h1>
        <p>
          We couldn&apos;t load your booking just now.
          {mailConfigured() ? " If you booked, the details are in your confirmation email." : ""} Try this page
          again in a few minutes, or <a href={wa} target="_blank" rel="noopener">WhatsApp us</a>.
        </p>
      </PageShell>
    );
  }
  if (!booking) notFound();

  const station = stationName(prices, booking.station);
  return (
    <PageShell settings={settings} cta={false}>
      <p className="opens">Booking confirmed</p>
      <DecorHeading lead="knight" trail={["die", "book"]}>
        <h1>You&apos;re booked{booking.firstName ? `, ${booking.firstName}` : ""}.</h1>
      </DecorHeading>
      <p>
        Thanks for booking with Bisaat Club.{" "}
        {mailConfigured()
          ? "We've emailed you these details."
          : "Keep this page: bookmark it or take a screenshot."}{" "}
        See you soon.
      </p>
      <section className="facts bk-done" aria-label="Your booking">
        <dl>
          <dt>Station</dt>
          <dd>{station}</dd>
          <dt>Date</dt>
          <dd>{formatDate(booking.date)}</dd>
          <dt>Time</dt>
          <dd>{formatRange(booking.hours)}</dd>
          <dt>Paid</dt>
          <dd>₹{booking.amount.toLocaleString("en-IN")}</dd>
          <dt>Reference</dt>
          <dd>{booking.ref}</dd>
        </dl>
      </section>
      <h2>Before you come</h2>
      <ul>
        <li>Please arrive at least 15 minutes before your slot.</li>
        <li>Under-18s are welcome with an adult guardian.</li>
        <li>Packaged food and drinks are sold at the club. No outside food, please.</li>
        <li>
          Need to change it? <a href={wa} target="_blank" rel="noopener">WhatsApp us</a> with your reference.
        </li>
      </ul>
      <HoursAndAddress settings={settings} />
      <p>
        The full house rules are on the <Link href="/visit">visit page</Link>.
      </p>
      <Link className="cta" href="/">
        Back to the floor
      </Link>
    </PageShell>
  );
}
