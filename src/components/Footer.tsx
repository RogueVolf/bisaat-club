import Link from "next/link";
import type { Settings } from "@/content/schema";
import { PAGE_LINKS } from "@/content/pages";
import { ContactDetails } from "./ContactDetails";
import { PendingPage } from "./PendingPage";

export function Footer({ settings }: { settings: Settings }) {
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
      <ContactDetails settings={settings} />
    </footer>
  );
}
