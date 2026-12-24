"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { otherLanguage } from "./lang";

/**
 * The language link: "Español" on an English page, "English" on a Spanish one. It leads to the same page in the other
 * language where one exists, and to that language's home page from everywhere else. It is followed rarely, so it
 * loads its page on the click instead of ahead of time.
 */
export function LangLink() {
  const to = otherLanguage(usePathname());
  return <Link href={to.href} lang={to.lang} hrefLang={to.lang} prefetch={false}>{to.label}</Link>;
}
