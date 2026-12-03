import type { Settings } from "@/content/schema";
import { Footer } from "./Footer";
import { Header } from "./Header";

/** Layout for the inner pages: ink header (logo links home), readable text on the sheet colour, booking, footer. */
export function PageShell({ settings, children }: { settings: Settings; children: React.ReactNode }) {
  return (
    <div id="inner">
      <Header settings={settings} home={false} />
      <main id="page">
        {children}
        <a className="cta" target="_blank" rel="noopener" href={settings.bookingUrl}>
          {settings.bookingLabel}
        </a>
      </main>
      <Footer settings={settings} />
    </div>
  );
}
