import Link from "next/link";
import type { PageSlug } from "@/content/pages";
import type { Zone } from "@/content/schema";

/** The labelled rooms on the floor; each links to its page unless that is the page being shown. */
export function ZoneList({ zones, current }: { zones: Zone[]; current?: PageSlug }) {
  const shown = zones.filter((z) => z.spotLabel);
  return (
    <ul className="zones">
      {shown.map((z) => (
        <li key={z.id}>
          {z.pageSlug && z.pageSlug !== current ? <Link href={`/${z.pageSlug}`}>{z.spotLabel}</Link> : <b>{z.spotLabel}</b>}
          <span>{z.kicker}</span>
        </li>
      ))}
    </ul>
  );
}
