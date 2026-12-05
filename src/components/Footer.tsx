import Link from "next/link";
import type { Settings } from "@/content/schema";
import { formatPhone } from "@/content/format";
import { PAGE_LINKS } from "@/content/pages";
import { PendingPage } from "./PendingPage";

export function Footer({ settings }: { settings: Settings }) {
  const { address: a } = settings;
  const place = [a.line1, a.street, a.locality, [a.city, a.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <footer id="foot">
      <nav aria-label="All pages">
        <ul>
          <li>
            <Link href="/">Home</Link>
          </li>
          {PAGE_LINKS.map(({ slug, label }) => (
            <li key={slug}>
              <Link href={`/${slug}`}>
                {label}
                <PendingPage />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <address>
        <b>Bisaat Club</b>
        <span>{place}</span>
        <span>{a.landmark}</span>
        <span>{`Hours: ${settings.hoursText}`}</span>
      </address>
      <p id="social">
        <a href={`tel:${settings.whatsapp}`}>{`Call ${formatPhone(settings.whatsapp)}`}</a>
        <a href={`https://www.instagram.com/${settings.instagram}`} target="_blank" rel="noopener">
          Instagram
        </a>
        <a href={`https://wa.me/${settings.whatsapp.slice(1)}`} target="_blank" rel="noopener">
          WhatsApp
        </a>
      </p>
    </footer>
  );
}
