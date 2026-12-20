import type { MetadataRoute } from "next";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const PAGES = ["", "/tour", "/check", "/learn", "/proof", "/change-the-answer", "/bring-your-list", "/for-districts", "/developers", "/stack", "/about", "/status"];

/** The public pages. Group pages are reached by search, not listed here. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE}${p}`, changeFrequency: p === "/status" ? "daily" : "monthly", priority: p === "" ? 1 : 0.7 }));
}
