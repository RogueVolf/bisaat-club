import type { Settings, Zone } from "@/content/schema";
import { moreLabel } from "@/content/format";
import { bookingCta } from "@/server/bookings/cta";

export function Sheet({ zone, settings }: { zone: Zone; settings: Settings }) {
  const cta = bookingCta(settings);
  return (
    <div id="sheet">
      <div id="copy" aria-live="polite">
        <div id="kicker">{zone.kicker}</div>
        <h1 id="title">{zone.title}</h1>
        <div id="rule"></div>
        <p id="body">{zone.body}</p>
        <div id="price">{zone.price}</div>
      </div>
      <div id="actions">
        <button id="next">Next room</button>
        <a
          id="book"
          href={cta.href}
          {...(cta.external ? { target: "_blank", rel: "noopener" } : {})}
        >
          {cta.label}
        </a>
      </div>
      {/* One row on phones: the zone's page link on the left, the map link on the right */}
      <div id="links">
        <a id="more" href={zone.pageSlug ? `/${zone.pageSlug}` : undefined} hidden={!zone.pageSlug}>
          {moreLabel(zone)}
        </a>
        <a id="find" target="_blank" rel="noopener" href={settings.mapsUrl}>
          {`Find us · ${settings.shortAddress}`}
        </a>
      </div>
    </div>
  );
}
