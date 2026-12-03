import type { Settings } from "@/content/schema";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { PrefetchPages } from "./PrefetchPages";

/** Layout for the inner pages: ink header (logo links home), readable text on the sheet colour, booking, footer. */
export function PageShell({ settings, children }: { settings: Settings; children: React.ReactNode }) {
  return (
    <div id="inner">
      <Header settings={settings} home={false} />
      <main id="page">
        {children}
        <a
          className="cta"
          href={settings.bookingUrl}
          {...(settings.bookingUrl.startsWith("https://") ? { target: "_blank", rel: "noopener" } : {})}
        >
          {settings.bookingLabel}
        </a>
      </main>
      <Footer settings={settings} />
      <PrefetchPages />
    </div>
  );
}
