import type { Metadata } from "next";
import { headers } from "next/headers";
import { preload } from "react-dom";
import { Stage } from "@/components/Stage";
import { localBusinessJsonLd, serializeJsonLd } from "@/content/structured-data";
import { siteUrl } from "@/server/site-url";
import { getSiteContent } from "@/server/content/repository";
import { POSTER_MODES, posterPath, posterPreloadMedia, type PosterShape } from "@/walkthrough/posters";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [{ content }, h, base] = await Promise.all([getSiteContent(), headers(), siteUrl()]);
  const nonce = h.get("x-nonce") ?? undefined;
  // The door's room poster is the first picture on the screen: fetch it with the HTML, not after the CSS.
  // One of the four matches (shape guess and system colour scheme); deep links to other zones get theirs from CSS.
  // Accepted costs: a stored or #...-day/-night mode that differs from the system scheme, a deep link to another
  // zone, or a wrong shape guess means the preloaded file goes unused and CSS downloads a second poster.
  // ReactDOM.preload(), not a rendered <link>: React turns a <link rel="preload"> in a server component into a
  // preload hint as well as the element, so the HTML carried each poster twice. A preload lands once in <head>,
  // after <meta name="viewport">; reactMaxHeadersLength: 0 (next.config.ts) keeps it out of an HTTP Link header,
  // whose media a phone would evaluate at a 980 px wide layout.
  for (const mode of POSTER_MODES) {
    for (const shape of ["portrait", "landscape"] as PosterShape[]) {
      preload(posterPath("door", mode, shape), { as: "image", media: posterPreloadMedia(mode, shape), fetchPriority: "high" });
    }
  }
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(localBusinessJsonLd(content.settings, base.origin, content.prices)) }}
      />
      <Stage content={content} />
    </>
  );
}
