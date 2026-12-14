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
  it("links all seven pages in menu order", () => {
    const hrefs = [...h.matchAll(/href="\/([a-z-]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([...PAGE_SLUGS]);
  });
  it("shows the full address, hours, a call link and WhatsApp", () => {
    expect(h).toContain("5th Floor, Gold Mani Business Centre, Coles Road, Frazer Town, Bengaluru 560005");
    expect(h).toContain(`Hours: ${settings.hoursText}`);
    expect(h).toContain('href="tel:+919945205694"');
    expect(h).toContain("Call +91 99452 05694");
    expect(h).toContain('href="https://wa.me/919945205694"');
  });
  it("has a close button", () => {
    expect(h).toMatch(/<button[^>]*aria-label="Close menu"/);
  });
});

describe("footer", () => {
  const h = renderToStaticMarkup(<Footer settings={settings} />);
  it("links home and all seven pages", () => {
    expect(h).toContain('href="/"');
    for (const slug of PAGE_SLUGS) expect(h).toContain(`href="/${slug}"`);
  });
  it("shows the address with landmark, hours, Instagram and WhatsApp", () => {
    expect(h).toContain(settings.address.line1);
    expect(h).toContain(settings.address.landmark);
    expect(h).toContain(settings.hoursText);
    expect(h).toContain('href="https://www.instagram.com/bisaatclub"');
    expect(h).toContain('href="https://wa.me/919945205694"');
  });
  it("shows the phone number as a call link", () => {
    expect(h).toContain('href="tel:+919945205694"');
    expect(h).toContain("Call +91 99452 05694");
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
