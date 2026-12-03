import type { SiteEvent, Settings } from "@/content/schema";
import { Prose } from "./Prose";

function when(e: SiteEvent, tz: string): string {
  const d = new Date(e.startsAt);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
  return `${day.replace(",", "")}, ${time}`;
}

export function EventList({ events, settings }: { events: SiteEvent[]; settings: Settings }) {
  if (events.length === 0) {
    return (
      <p className="noevents">
        {`Nothing on the calendar yet. Follow `}
        <a href={`https://www.instagram.com/${settings.instagram}`} target="_blank" rel="noopener">
          {`@${settings.instagram}`}
        </a>
        {` for what's coming.`}
      </p>
    );
  }
  return (
    <ul className="events">
      {events.map((e) => (
        <li key={e.id}>
          <h3>{e.title}</h3>
          <p className="when">
            <time dateTime={e.startsAt}>{when(e, settings.timezone)}</time>
            {e.price ? ` · ${e.price}` : null}
          </p>
          <Prose text={e.description} />
          {e.bookingUrl ? (
            <a href={e.bookingUrl} {...(e.bookingUrl.startsWith("https://") ? { target: "_blank", rel: "noopener" } : {})}>
              Book this event
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
