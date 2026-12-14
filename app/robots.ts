import type { MetadataRoute } from "next";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";

/** Pages are open to crawlers; each group page sets its own noindex when it shows missing years. The API is for keys. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/feeds/"] }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
