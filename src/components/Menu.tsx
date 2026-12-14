import Link from "next/link";
import { formatPhone, fullAddress } from "@/content/format";
import { PAGE_LINKS } from "@/content/pages";
import type { Settings } from "@/content/schema";
import { PendingPage } from "./PendingPage";

/**
 * The page menu, server-rendered so its links are in the HTML for crawlers and no-JS visitors.
 * MenuButton opens it with showModal(), which traps focus and closes on Escape. The close button is a
 * `method="dialog"` form, so closing needs no script of its own. Below the pages: the full address, hours, and
 * call and WhatsApp links, so the homepage (which has no footer) carries them too.
 */
export function Menu({ settings }: { settings: Settings }) {
  const { address: a } = settings;
  return (
    <dialog id="menu" aria-label="Pages">
      <form method="dialog">
        <button id="menuclose" aria-label="Close menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18"></path>
          </svg>
        </button>
      </form>
      <nav aria-label="Pages">
        <ul>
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
      <section id="menucontact" aria-label="Contact">
        <address>
          <a href={settings.mapsUrl} target="_blank" rel="noopener">
            {fullAddress(a)}
          </a>
          {a.landmark ? <span>{a.landmark}</span> : null}
          <span>{`Hours: ${settings.hoursText}`}</span>
        </address>
        <p>
          <a href={`tel:${settings.whatsapp}`}>{`Call ${formatPhone(settings.whatsapp)}`}</a>
          <a href={`https://wa.me/${settings.whatsapp.slice(1)}`} target="_blank" rel="noopener">
            WhatsApp
          </a>
        </p>
      </section>
    </dialog>
  );
}
