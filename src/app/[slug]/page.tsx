import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { BaithakDetails } from "@/components/blocks/BaithakDetails";
import { EventList } from "@/components/blocks/EventList";
import { Faq } from "@/components/blocks/Faq";
import { GamesGallery } from "@/components/blocks/GamesGallery";
import { HoursAndAddress } from "@/components/blocks/HoursAndAddress";
import { HouseRules } from "@/components/blocks/HouseRules";
import { MenuList } from "@/components/blocks/MenuList";
import { PriceTable } from "@/components/blocks/PriceTable";
import { Prose } from "@/components/blocks/Prose";
import { RaceWeekDetails } from "@/components/blocks/RaceWeekDetails";
import { ZoneList } from "@/components/blocks/ZoneList";
import { OpensLine } from "@/components/OpensLine";
import { PageShell } from "@/components/PageShell";
import { upcomingEvents } from "@/content/events";
import { GAME_CATEGORIES } from "@/content/games";
import { baithakJsonLd, breadcrumbJsonLd, eventJsonLd, localBusinessJsonLd, raceWeekJsonLd, serializeJsonLd } from "@/content/structured-data";
import { PAGE_LINKS, PAGE_SLUGS, pageTitle, type PageSlug } from "@/content/pages";
import type { SiteContent } from "@/content/schema";
import { getSiteContent, pageFor } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";
import { listAvailableMenu, type MenuItem } from "@/server/menu/repository";
import { siteUrl } from "@/server/site-url";

type Props = { params: Promise<{ slug: string }> };

/** Exact, case-sensitive match: "/Prices" is a 404, not the prices page. */
function asSlug(slug: string): PageSlug {
  if (!(PAGE_SLUGS as readonly string[]).includes(slug)) notFound();
  return slug as PageSlug;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = asSlug((await params).slug);
  const { content } = await getSiteContent();
  const page = pageFor(content, slug);
  const title = pageTitle(page.title);
  return {
    title,
    description: page.description,
    alternates: { canonical: `/${slug}` },
    // Replaces the layout's openGraph object wholesale, so the shared fields are repeated here.
    openGraph: {
      type: "website",
      siteName: "Bisaat Club",
      locale: "en_IN",
      title,
      description: page.description,
      url: `/${slug}`,
    },
  };
}

/** The data-driven blocks each page shows after its intro. */
function Blocks({ slug, content, now, menu }: { slug: PageSlug; content: SiteContent; now: number; menu: MenuItem[] | null }) {
  const { settings, prices } = content;
  switch (slug) {
    case "ps5":
      return <PriceTable prices={prices} ids={["ps5-couch"]} />;
    case "sim-racing":
      // "sim-rig" holds both rigs; older content has a price per rig
      return <PriceTable prices={prices} ids={["sim-rig", "ps5-sim", "xbox-sim"]} />;
    case "third-space":
      return (
        <>
          <HouseRules rules={settings.houseRules} />
          <PriceTable prices={prices} ids={["chill-pass", "library"]} />
          <GamesGallery categories={GAME_CATEGORIES} />
        </>
      );
    case "whats-here":
      return <ZoneList zones={content.zones} current={slug} />;
    case "prices":
      return <PriceTable prices={prices} paymentMethods={settings.paymentMethods} />;
    case "library":
      return <PriceTable prices={prices} ids={["library"]} />;
    case "food":
      return <MenuList items={menu} />;
    case "baithak":
      return null;
    case "race-week":
      return null;
    case "events":
      return <EventList events={upcomingEvents(content.events, now)} settings={settings} />;
    case "visit":
      return null; // after the sections: the visit copy points "below" to the address and rules
  }
}

/** The live Food & Drinks items, or null when they can't be read (not configured, or the database is down). */
async function loadMenu(slug: PageSlug): Promise<MenuItem[] | null> {
  if (slug !== "food") return null;
  try {
    return await listAvailableMenu(await getBookingsDb());
  } catch {
    console.warn("content: the food menu can't be read right now");
    return null;
  }
}

export default async function InnerPage({ params }: Props) {
  const slug = asSlug((await params).slug);
  const [{ content }, h, base, menu] = await Promise.all([getSiteContent(), headers(), siteUrl(), loadMenu(slug)]);
  const nonce = h.get("x-nonce") ?? undefined;
  const page = pageFor(content, slug);
  const { settings } = content;
  // Server component, rendered per request: the current time is the point, not a purity bug.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const label = PAGE_LINKS.find((l) => l.slug === slug)!.label;
  const jsonLd: object[] = [
    breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: label, path: `/${slug}` }], base.origin),
    ...(slug === "events" ? upcomingEvents(content.events, now).map((e) => eventJsonLd(e, settings, base.origin)) : []),
    ...(slug === "visit" ? [localBusinessJsonLd(settings, base.origin)] : []),
    ...(slug === "baithak" ? [baithakJsonLd(settings, base.origin)] : []),
    ...(slug === "race-week" ? [raceWeekJsonLd(settings, base.origin)] : []),
  ];
  const whatsapp = { href: `https://wa.me/${settings.whatsapp.slice(1)}`, label: "Book on WhatsApp", external: true };
  return (
    <PageShell settings={settings} cta={slug === "baithak" || slug === "race-week" ? whatsapp : true}>
      {jsonLd.map((obj, i) => (
        <script key={i} type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: serializeJsonLd(obj) }} />
      ))}
      <h1>{page.heading}</h1>
      <OpensLine settings={settings} now={now} />
      {slug === "baithak" ? <BaithakDetails /> : null}
      {slug === "race-week" ? <RaceWeekDetails /> : null}
      <Prose text={page.intro} />
      <Blocks slug={slug} content={content} now={now} menu={menu} />
      {page.sections.map((s, i) => (
        // Index keys: headings are owner-edited text and may repeat.
        <section key={i}>
          <h2>{s.heading}</h2>
          <Prose text={s.body} />
        </section>
      ))}
      {slug === "visit" ? (
        <>
          <HoursAndAddress settings={settings} />
          <HouseRules rules={settings.houseRules} />
        </>
      ) : null}
      {page.faq?.length ? <Faq items={page.faq} /> : null}
    </PageShell>
  );
}
