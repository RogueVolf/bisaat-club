import type { Metadata } from "next";
import { DecorHeading } from "@/components/Decor";
import { PageShell } from "@/components/PageShell";
import { bookableDates, startHours } from "@/booking/rules";
import type { PriceItem, Settings } from "@/content/schema";
import { mailConfigured } from "@/server/bookings/mailer";
import { bookingOpen } from "@/server/bookings/open";
import { availability } from "@/server/bookings/repository";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";
import { BookingFlow, type StationOption } from "./BookingFlow";

export const dynamic = "force-dynamic";

const TITLE = "Book a slot · Bisaat Club";
const DESCRIPTION = "Book a PS5 or sim racing slot at Bisaat Club in Frazer Town: pick a time, pay by UPI, upload the screenshot.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/book" },
  openGraph: { type: "website", siteName: "Bisaat Club", locale: "en_IN", title: TITLE, description: DESCRIPTION, url: "/book" },
};

/** The bookable stations with both rates, named by their price item ("PS5 couch station, up to 4 players"). */
function stationOptions(settings: Settings, prices: PriceItem[]): StationOption[] {
  return settings.booking.stations.flatMap((id) => {
    const p = prices.find((x) => x.id === id);
    if (!p || p.weekdayRate == null || p.weekendRate == null) return [];
    const [name, ...rest] = p.item.split(",");
    return [{ id, name: name.trim(), detail: rest.join(",").trim(), weekdayRate: p.weekdayRate, weekendRate: p.weekendRate }];
  });
}

type Ready = { kind: "ready"; stations: StationOption[]; dates: string[]; initial: React.ComponentProps<typeof BookingFlow>["initial"] };

async function load(settings: Settings, prices: PriceItem[], now: number): Promise<Ready | { kind: "off" | "down" }> {
  if (!bookingOpen()) return { kind: "off" };
  const stations = stationOptions(settings, prices);
  const dates = bookableDates(settings, now);
  if (stations.length === 0 || dates.length === 0) return { kind: "off" };
  try {
    const taken = await availability(await getBookingsDb(), dates[0], now);
    return { kind: "ready", stations, dates, initial: { date: dates[0], taken, startHours: startHours(settings, dates[0], now) } };
  } catch {
    console.error("book: availability lookup failed");
    return { kind: "down" };
  }
}

function WhatsAppFallback({ settings, lead }: { settings: Settings; lead: string }) {
  return (
    <div className="bk-off">
      <p className="bk-off-lead">{lead}</p>
      <p>Message us on WhatsApp with the station, day and time you&apos;d like, and we&apos;ll book you in.</p>
      <a className="cta" href={`https://wa.me/${settings.whatsapp.slice(1)}`} target="_blank" rel="noopener">
        Book on WhatsApp
      </a>
    </div>
  );
}

export default async function BookPage() {
  const { content } = await getSiteContent();
  const { settings, prices } = content;
  // Server component, rendered per request: the current time is the point, not a purity bug.
  // eslint-disable-next-line react-hooks/purity
  const state = await load(settings, prices, Date.now());
  return (
    <PageShell settings={settings} cta={false}>
      <DecorHeading lead="knight" trail={["controller", "wheel"]}>
        <h1>Book a slot</h1>
      </DecorHeading>
      {state.kind === "ready" ? (
        <>
          <p className="bk-intro">
            Pick a station and a time, pay by UPI, then upload the payment screenshot. We hold the hours for you for{" "}
            {settings.booking.holdMinutes} minutes while you pay.
          </p>
          <BookingFlow
            stations={state.stations}
            dates={state.dates}
            initial={state.initial}
            whatsapp={settings.whatsapp}
            holdMinutes={settings.booking.holdMinutes}
            emailOn={mailConfigured()}
          />
        </>
      ) : state.kind === "off" ? (
        <WhatsAppFallback settings={settings} lead="Online booking isn't open yet." />
      ) : (
        <WhatsAppFallback settings={settings} lead="Online booking is unavailable right now." />
      )}
    </PageShell>
  );
}
