import type { Settings } from "@/content/schema";
import { Header } from "@/components/Header";

/** The inner-page header and sheet, without the public footer, booking button or page prefetching. */
export function AdminShell({ settings, children }: { settings: Settings; children: React.ReactNode }) {
  return (
    <div id="inner">
      <Header settings={settings} home={false} />
      <main id="page" className="adm-page">
        <div className="bk adm">{children}</div>
      </main>
    </div>
  );
}
