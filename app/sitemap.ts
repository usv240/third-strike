import type { MetadataRoute } from "next";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const PAGES = ["", "/es", "/tour", "/check", "/map", "/es/map", "/learn", "/proof", "/proof/method", "/change-the-answer", "/bring-your-list", "/for-districts", "/developers", "/stack", "/about", "/status"];
// The home page and its Spanish twin name each other, so a search engine offers each reader the right one.
const TWINS = { languages: { en: `${SITE}/`, es: `${SITE}/es` } };

/** The public pages. Group pages are reached by search, not listed here. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({
    url: `${SITE}${p}`,
    changeFrequency: p === "/status" ? "daily" : "monthly",
    priority: p === "" ? 1 : 0.7,
    ...(p === "" || p === "/es" ? { alternates: TWINS } : {}),
  }));
}
