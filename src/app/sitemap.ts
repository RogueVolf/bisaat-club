import type { MetadataRoute } from "next";
import { PAGE_SLUGS } from "@/content/pages";
import { siteUrl } from "@/server/site-url";

// No lastmod: content has no reliable modification timestamp, and Google ignores a wrong one.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (await siteUrl()).origin;
  return [`${base}/`, ...PAGE_SLUGS.map((s) => `${base}/${s}`), `${base}/book`].map((url) => ({ url }));
}
