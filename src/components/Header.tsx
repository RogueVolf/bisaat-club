import Link from "next/link";
import type { Settings } from "@/content/schema";
import { formatOpensLabel, isOpen } from "@/content/format";
import { Menu } from "./Menu";
import { MenuButton } from "./MenuButton";
import { ModeToggle } from "./ModeToggle";
import { OpeningStatus } from "./OpeningStatus";

export function Header({ settings, home }: { settings: Settings; home: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  const logo = <img id="brand" src="/brand/logo.webp" alt="Bisaat Club" />;
  return (
    <header id="top">
      {home ? logo : <Link id="home" href="/">{logo}</Link>}
      <div id="right">
        <div id="open">
          <OpeningStatus
            openingAt={settings.openingAt}
            opensLabel={formatOpensLabel(settings.openingAt, settings.timezone)}
            openLabel={settings.openLabel}
            hoursText={settings.hoursText}
            // Server component, rendered per request: the current time is the point, not a purity bug.
            // eslint-disable-next-line react-hooks/purity
            initiallyOpen={isOpen(settings.openingAt, Date.now())}
          />
        </div>
        {/* On the homepage the walk-through controller drives the toggle (it also relights the room) */}
        <ModeToggle standalone={!home} />
        <MenuButton />
      </div>
      <Menu settings={settings} />
    </header>
  );
}
