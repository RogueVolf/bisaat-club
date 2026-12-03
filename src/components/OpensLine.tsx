import { formatOpensLabel, isOpen } from "@/content/format";
import type { Settings } from "@/content/schema";

/** "Opens Sat 12 Dec" until the club opens, then nothing. */
export function OpensLine({ settings, now }: { settings: Settings; now: number }) {
  if (isOpen(settings.openingAt, now)) return null;
  return <p className="opens">{formatOpensLabel(settings.openingAt, settings.timezone)}</p>;
}
