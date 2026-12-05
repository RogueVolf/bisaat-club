import { formatPhone } from "@/content/format";
import type { Settings } from "@/content/schema";

/** Address, landmark, hours, phone and payment from settings, with a link to the map. */
export function HoursAndAddress({ settings }: { settings: Settings }) {
  const a = settings.address;
  const place = [a.line1, a.street, a.locality, [a.city, a.postalCode].filter(Boolean).join(" ")].join(", ");
  return (
    <section className="facts" aria-label="Address and hours">
      <dl>
        <dt>Address</dt>
        <dd>{place}</dd>
        <dt>Landmark</dt>
        <dd>{a.landmark}</dd>
        <dt>Hours</dt>
        <dd>{settings.hoursText}</dd>
        <dt>Phone</dt>
        <dd>
          <a href={`tel:${settings.whatsapp}`}>{formatPhone(settings.whatsapp)}</a>
        </dd>
        <dt>Payment</dt>
        <dd>{settings.paymentMethods.join(", ")}</dd>
      </dl>
      <a className="maplink" href={settings.mapsUrl} target="_blank" rel="noopener">
        Open in Google Maps
      </a>
    </section>
  );
}
