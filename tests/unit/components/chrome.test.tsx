import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Menu } from "@/components/Menu";
import { PageShell } from "@/components/PageShell";
import { Sheet } from "@/components/Sheet";
import { PAGE_SLUGS } from "@/content/pages";
import { SEED } from "@/content/seed";

// The background prefetcher needs a mounted app router, which a static render does not have.
vi.mock("@/components/PrefetchPages", () => ({ PrefetchPages: () => null }));

const bookingIsOpen = vi.hoisted(() => ({ value: true }));
vi.mock("@/server/bookings/open", () => ({ bookingOpen: () => bookingIsOpen.value }));

const { settings } = SEED;
const zone = (id: string) => SEED.zones.find((z) => z.id === id)!;
const more = (h: string) => h.match(/<a[^>]*id="more"[^>]*>[^]*?<\/a>/)![0];

describe("header", () => {
  it("links the logo home on inner pages", () => {
    const h = renderToStaticMarkup(<Header settings={settings} home={false} />);
    expect(h).toMatch(/<a[^>]*href="\/"[^>]*><img[^>]*id="brand"/);
  });
  it("does not link the logo on the homepage", () => {
    const h = renderToStaticMarkup(<Header settings={settings} home />);
    expect(h).not.toContain('href="/"');
    expect(h).toContain('id="brand"');
  });
  it("puts the menu button beside the mode toggle", () => {
    const h = renderToStaticMarkup(<Header settings={settings} home />);
    const btn = h.match(/<button[^>]*id="menubtn"[^>]*>/)![0];
    expect(btn).toContain('aria-haspopup="dialog"');
    expect(btn).toContain('aria-controls="menu"');
    expect(btn).toContain('aria-label="Menu"');
    expect(h).toMatch(/id="mode"[^]*id="menubtn"/);
    expect(h).toContain('<dialog id="menu" aria-label="Pages"');
  });
});

describe("menu", () => {
  const h = renderToStaticMarkup(<Menu settings={settings} />);
  it("links all nine pages in menu order", () => {
    // Scope to the page nav: the contact block below it adds its own internal link (the Book button).
    const nav = h.slice(h.indexOf("<nav"), h.indexOf("</nav>"));
    const hrefs = [...nav.matchAll(/href="\/([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([...PAGE_SLUGS]);
  });
  it("shows the same contact details as the footer", () => {
    const foot = renderToStaticMarkup(<Footer settings={settings} />);
    const contact = (html: string) => html.slice(html.indexOf("<address>"));
    expect(contact(h).replace(/<\/section><\/dialog>$/, "")).toBe(contact(foot).replace(/<\/footer>$/, ""));
  });
  it("has a close button", () => {
    expect(h).toMatch(/<button[^>]*aria-label="Close menu"/);
  });
});

describe("footer", () => {
  const h = renderToStaticMarkup(<Footer settings={settings} />);
  it("links home and all nine pages", () => {
    expect(h).toContain('href="/"');
    for (const slug of PAGE_SLUGS) expect(h).toContain(`href="/${slug}"`);
  });
  it("shows the name, exact address, directions and hours as text", () => {
    expect(h).toContain("<b>Bisaat Club</b>");
    expect(h).toContain("<span>5th Floor, Gold Mani Business Center, 39/1, Coles Road, Frazer Town, Bangalore, Karnataka 560005</span>");
    expect(h).toContain("<span>Take the lift to the 4th floor, then one flight of stairs up.</span>");
    expect(h).toContain("<span>Open 11 AM to 11 PM, every day</span>");
  });
  it("has the phone as a call link, the Book button, Get directions and Instagram", () => {
    expect(h).toMatch(/<a[^>]*href="tel:\+919945205694"[^>]*>\+91 99452 05694<\/a>/);
    // Online booking is open in this render (bookingIsOpen default true), so the Book button is the website one.
    expect(h).toMatch(/<a[^>]*href="\/book"[^>]*>Book a slot<\/a>/);
    expect(h).toMatch(/<a[^>]*href="https:\/\/maps\.app\.goo\.gl\/CsqWQugs4k1pboaD9"[^>]*>Get directions<\/a>/);
    expect(h).toMatch(/<a[^>]*href="https:\/\/instagram\.com\/bisaatclub"[^>]*>Instagram<\/a>/);
  });
});

describe("page shell", () => {
  const h = renderToStaticMarkup(
    <PageShell settings={settings}>
      <h1>Inner</h1>
    </PageShell>,
  );
  it("wraps the page in header, main, booking button and footer", () => {
    expect(h).toMatch(/<header id="top"[^]*<main id="page">[^]*<h1>Inner<\/h1>[^]*<footer/);
    expect(h).toMatch(/<a[^>]*href="\/"[^>]*><img[^>]*id="brand"/);
    expect(h).toMatch(new RegExp(`<a[^>]*href="${settings.bookingUrl}"[^>]*>${settings.bookingLabel}</a>`));
  });
  const cta = (bookingUrl: string) =>
    renderToStaticMarkup(<PageShell settings={{ ...settings, bookingUrl }}>x</PageShell>).match(/<a class="cta"[^>]*>/)![0];
  it("opens an https booking link in a new tab", () => {
    expect(cta("https://wa.me/919945205694")).toContain('target="_blank"');
    expect(cta("https://wa.me/919945205694")).toContain('rel="noopener"');
  });
  it("keeps a non-https booking link (tel:, mailto:) in the same tab", () => {
    expect(cta("tel:+919945205694")).not.toContain("target=");
    expect(cta("tel:+919945205694")).not.toContain("rel=");
  });
});

describe("booking button while online booking is off", () => {
  it("points the sheet and inner pages at WhatsApp, in a new tab", () => {
    bookingIsOpen.value = false;
    try {
      const sheet = renderToStaticMarkup(<Sheet zone={zone("door")} settings={settings} />).match(/<a[^>]*id="book"[^>]*>[^]*?<\/a>/)![0];
      expect(sheet).toContain('href="https://wa.me/919945205694"');
      expect(sheet).toContain('target="_blank"');
      expect(sheet).toContain("Book on WhatsApp");
      const page = renderToStaticMarkup(<PageShell settings={settings}>x</PageShell>).match(/<a class="cta"[^>]*>[^]*?<\/a>/)![0];
      expect(page).toContain('href="https://wa.me/919945205694"');
      expect(page).toContain("Book on WhatsApp");
    } finally {
      bookingIsOpen.value = true;
    }
  });
});

describe("zone link in the sheet", () => {
  it("links the sim racing zone to its page", () => {
    const a = more(renderToStaticMarkup(<Sheet zone={zone("race")} settings={settings} />));
    expect(a).toContain('href="/sim-racing"');
    expect(a).toContain("More about Sim rigs →");
    expect(a).not.toContain("hidden");
  });
  it("hides the link for the door, which has no page", () => {
    const a = more(renderToStaticMarkup(<Sheet zone={zone("door")} settings={settings} />));
    expect(a).toContain("hidden");
    expect(a).not.toContain("href=");
  });
});
