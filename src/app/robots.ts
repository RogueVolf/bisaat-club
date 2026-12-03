import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/site-url";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = (await siteUrl()).origin;
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
