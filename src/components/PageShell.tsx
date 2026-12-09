import type { Settings } from "@/content/schema";
import { bookingCta } from "@/server/bookings/cta";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { PrefetchPages } from "./PrefetchPages";

/**
 * Layout for the inner pages: ink header (logo links home), readable text on the sheet colour, booking, footer.
 * `cta={false}` leaves out the booking button (the booking pages have their own actions).
 */
export function PageShell({ settings, children, cta = true }: { settings: Settings; children: React.ReactNode; cta?: boolean }) {
  const book = cta ? bookingCta(settings) : null;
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
      <Footer settings={settings} />
      <PrefetchPages />
    </div>
  );
}
