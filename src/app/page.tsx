import type { Metadata } from "next";
import { headers } from "next/headers";
import { Stage } from "@/components/Stage";
import { localBusinessJsonLd, serializeJsonLd } from "@/content/structured-data";
import { siteUrl } from "@/server/site-url";
import { getSiteContent } from "@/server/content/repository";
import { POSTER_MODES, posterPath, posterPreloadMedia, type PosterShape } from "@/walkthrough/posters";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [{ content }, h, base] = await Promise.all([getSiteContent(), headers(), siteUrl()]);
  const nonce = h.get("x-nonce") ?? undefined;
  return (
    <>
      {/* The door's room poster is the first picture on the screen: fetch it with the HTML, not after the CSS.
          One of the four matches (shape guess and system colour scheme); deep links to other zones get theirs from CSS.
          Accepted costs: a stored or #...-day/-night mode that differs from the system scheme, a deep link to another
          zone, or a wrong shape guess means the preloaded file goes unused and CSS downloads a second poster.
          Plain <link> elements (React hoists them into <head>), not ReactDOM.preload(): Next sends those as an HTTP
          Link header, whose media a phone evaluates before <meta name="viewport">, at a 980 px wide layout. */}
      {POSTER_MODES.flatMap((mode) =>
        (["portrait", "landscape"] as PosterShape[]).map((shape) => (
          <link key={mode + shape} rel="preload" as="image" href={posterPath("door", mode, shape)} media={posterPreloadMedia(mode, shape)} fetchPriority="high" />
        )),
      )}
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(localBusinessJsonLd(content.settings, base.origin, content.prices)) }}
      />
      <Stage content={content} />
    </>
  );
}
