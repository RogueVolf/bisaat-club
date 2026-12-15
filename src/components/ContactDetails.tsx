import { formatPhone, fullAddress, hoursLine } from "@/content/format";
import type { Settings } from "@/content/schema";

/**
 * The club's name, address, directions, hours and phone as real text, with "Book on WhatsApp", "Get directions"
 * and Instagram links. One component so the name, address and phone read the same on every page (footer, the
 * homepage menu). Styled by its container (#foot, #menucontact).
 */
export function ContactDetails({ settings }: { settings: Settings }) {
  const { address: a } = settings;
  return (
    <>
      <address>
        <b>Bisaat Club</b>
        <span>{fullAddress(a)}</span>
        {a.landmark ? <span>{a.landmark}</span> : null}
        <span>{hoursLine(settings)}</span>
        <a className="tel" href={`tel:${settings.whatsapp}`}>{formatPhone(settings.whatsapp)}</a>
      </address>
      <p className="contact-buttons">
        <a className="btn" href={`https://wa.me/${settings.whatsapp.slice(1)}`} target="_blank" rel="noopener">
          Book on WhatsApp
        </a>
        <a className="btn btn-quiet" href={settings.mapsUrl} target="_blank" rel="noopener">
          Get directions
        </a>
      </p>
      <p className="contact-social">
        <a href={`https://instagram.com/${settings.instagram}`} target="_blank" rel="noopener">
          Instagram
        </a>
      </p>
    </>
  );
}
