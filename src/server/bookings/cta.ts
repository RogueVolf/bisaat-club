import "server-only";
import type { Settings } from "@/content/schema";
import { bookingOpen } from "./open";

export type BookingCta = { href: string; label: string; external: boolean };

/**
 * The site's Book button. While online booking is off, a button that points at the /book pages keeps the
 * WhatsApp link instead, so visitors are never sent to a page that says "isn't open yet".
 */
export function bookingCtaFor(settings: Settings, open: boolean): BookingCta {
  if (settings.bookingUrl.startsWith("/book") && !open) {
    return { href: `https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`, label: "Book on WhatsApp", external: true };
  }
  return { href: settings.bookingUrl, label: settings.bookingLabel, external: settings.bookingUrl.startsWith("https://") };
}

export function bookingCta(settings: Settings): BookingCta {
  return bookingCtaFor(settings, bookingOpen());
}
