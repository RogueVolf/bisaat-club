import type { Settings } from "@/content/schema";
import { bookingCta } from "@/server/bookings/cta";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { PrefetchPages } from "./PrefetchPages";

/**
 * Layout for the inner pages: ink header (logo links home), readable text on the sheet colour, booking, footer.
 * `cta={false}` leaves out the booking button (the booking pages have their own actions); `cta` as a link replaces
 * it (Bisaat Baithak books on WhatsApp).
 */
export function PageShell({
  settings,
  children,
  cta = true,
  footer = true,
}: {
  settings: Settings;
  children: React.ReactNode;
  cta?: boolean | { href: string; label: string; external: boolean };
  // The streaming fallback (loading.tsx) sets this false: without JS the fallback is not swapped out, so a
  // footer here would leave two on the page. The header still renders, which is what keeps the layout steady.
  footer?: boolean;
}) {
  const book = cta === true ? bookingCta(settings) : cta || null;
  return (
    <div id="inner">
      <Header settings={settings} home={false} />
      <main id="page">
        {children}
        {book ? (
          <a
            className="cta"
            href={book.href}
            {...(book.external ? { target: "_blank", rel: "noopener" } : {})}
          >
            {book.label}
          </a>
        ) : null}
      </main>
      {footer ? <Footer settings={settings} /> : null}
      <PrefetchPages />
    </div>
  );
}
