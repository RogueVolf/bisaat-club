import { formatPhone, fullAddress, hoursLine } from "@/content/format";
import type { Settings } from "@/content/schema";
import { bookingCta } from "@/server/bookings/cta";

/** Address, directions, hours, phone and payment from settings, with directions and the Book button. */
export function HoursAndAddress({ settings }: { settings: Settings }) {
  const a = settings.address;
  const book = bookingCta(settings);
  return (
    <section className="facts" aria-label="Address and hours">
      <dl>
        <dt>Address</dt>
        <dd>{fullAddress(a)}</dd>
        <dt>Directions</dt>
        <dd>{a.landmark}</dd>
        <dt>Hours</dt>
        <dd>{hoursLine(settings)}</dd>
        <dt>Phone</dt>
        <dd>
          <a href={`tel:${settings.whatsapp}`}>{formatPhone(settings.whatsapp)}</a>
        </dd>
        <dt>Payment</dt>
        <dd>{settings.paymentMethods.join(", ")}</dd>
      </dl>
      <p className="facts-actions">
        <a className="maplink" href={settings.mapsUrl} target="_blank" rel="noopener">
          Get directions
        </a>
        <a className="maplink" href={book.href} {...(book.external ? { target: "_blank", rel: "noopener" } : {})}>
          {book.label}
        </a>
      </p>
    </section>
  );
}
