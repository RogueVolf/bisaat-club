import type { Settings } from "@/content/schema";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { PrefetchPages } from "./PrefetchPages";

/**
 * Layout for the inner pages: ink header (logo links home), readable text on the sheet colour, booking, footer.
 * `cta={false}` leaves out the booking button (the booking pages have their own actions).
 */
export function PageShell({ settings, children, cta = true }: { settings: Settings; children: React.ReactNode; cta?: boolean }) {
  return (
    <div id="inner">
      <Header settings={settings} home={false} />
      <main id="page">
        {children}
        {cta ? (
          <a
            className="cta"
            href={settings.bookingUrl}
            {...(settings.bookingUrl.startsWith("https://") ? { target: "_blank", rel: "noopener" } : {})}
          >
            {settings.bookingLabel}
          </a>
        ) : null}
      </main>
      <Footer settings={settings} />
      <PrefetchPages />
    </div>
  );
}
