"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LangLink } from "./LangLink";
import { MobileMenu } from "./MobileMenu";
import { ShellAnchor } from "./ShellAnchor";
import { ExplainToggle, ThemeToggle } from "./Toggles";
import { SHELL, langOf } from "./lang";

function Mark() {
  return (
    <span className="wordmark-mark" aria-hidden="true">
      <i style={{ background: "var(--card-white)", boxShadow: "inset 0 0 0 2px var(--ink)" }} />
      <i style={{ background: "var(--canary)" }} />
      <i style={{ background: "var(--pink)" }} />
    </span>
  );
}

/**
 * The header on every page. Under /es it reads in Spanish, and the language link, the last stop in the row, leads to
 * the same page in the other language.
 */
export function SiteHeader() {
  const lang = langOf(usePathname());
  const w = SHELL[lang];
  return (
    <header className="site-header" lang={lang === "es" ? "es" : undefined}>
      <div className="wrap bar">
        <Link href={w.home.href} className="wordmark" aria-label={w.home.label}>
          <Mark />
          Third Strike
        </Link>
        <nav className="nav-links desk" aria-label={w.navLabel}>
          {w.nav.map((n) => <ShellAnchor key={n.href} item={n} mark={w.englishMark} />)}
          <ExplainToggle lang={lang} />
          <ThemeToggle lang={lang} />
          <LangLink />
        </nav>
        <MobileMenu lang={lang} />
      </div>
    </header>
  );
}
