import { formatOpensLabel, isOpen } from "@/content/format";
import { SEED } from "@/content/seed";
import { getSiteContent } from "@/server/content/repository";
import { OG_SIZE, ogImage } from "@/server/og";

export const alt = "Bisaat Club. Play. Read. Stay.";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 60;

export default async function Image() {
  const { settings } = await getSiteContent()
    .then((r) => r.content)
    .catch(() => SEED);
  const opens = isOpen(settings.openingAt, Date.now())
    ? `${settings.openLabel} · ${settings.hoursText}`
    : formatOpensLabel(settings.openingAt, settings.timezone);
  return ogImage(opens, "Play. Read. Stay.");
}
