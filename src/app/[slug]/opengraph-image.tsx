import { notFound } from "next/navigation";
import { formatOpensLabel, isOpen } from "@/content/format";
import { PAGE_SLUGS } from "@/content/pages";
import { SEED } from "@/content/seed";
import { getSiteContent, pageFor } from "@/server/content/repository";
import { OG_SIZE, ogImage } from "@/server/og";

export const alt = "Bisaat Club";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 60;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  if (!(PAGE_SLUGS as readonly string[]).includes(slug)) notFound();
  const content = await getSiteContent()
    .then((r) => r.content)
    .catch(() => SEED);
  const { settings } = content;
  const page = pageFor(content, slug as (typeof PAGE_SLUGS)[number]);
  const opens = isOpen(settings.openingAt, Date.now())
    ? `${settings.openLabel} · ${settings.hoursText}`
    : formatOpensLabel(settings.openingAt, settings.timezone);
  return ogImage(opens, page.heading, page.heading.length > 24 ? 72 : 96);
}
