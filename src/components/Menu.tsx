import Link from "next/link";
import { PAGE_LINKS } from "@/content/pages";
import type { Settings } from "@/content/schema";
import { ContactDetails } from "./ContactDetails";
import { PendingPage } from "./PendingPage";

/**
 * The page menu, server-rendered so its links are in the HTML for crawlers and no-JS visitors.
 * MenuButton opens it with showModal(), which traps focus and closes on Escape. The close button is a
 * `method="dialog"` form, so closing needs no script of its own. Below the pages: the contact details (ContactDetails), so the homepage (which has no footer) carries them too.
 */
export function Menu({ settings }: { settings: Settings }) {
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
        <ContactDetails settings={settings} />
      </section>
    </dialog>
  );
}
