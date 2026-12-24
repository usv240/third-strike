"use client";

import { usePathname } from "next/navigation";
import { LangLink } from "./LangLink";
import { ShellAnchor } from "./ShellAnchor";
import { SHELL, langOf } from "./lang";

/**
 * The footer on every page. Under /es it reads in Spanish: the pages that exist in Spanish come first, and each
 * column of pages written only in English says so once, on its heading.
 */
export function SiteFooter() {
  const lang = langOf(usePathname());
  const w = SHELL[lang];
  const f = w.footer;
  return (
    <footer className="site-footer" lang={lang === "es" ? "es" : undefined}>
      <div className="wrap">
        <div className="footer-cols">
          {f.columns.map((c) => (
            <div key={c.title}>
              <h2>
                {c.title}
                {c.english ? <> <span className="en-mark">{w.englishMark}</span></> : null}
              </h2>
              <ul>
                {c.links.map((l) => <li key={l.href}><ShellAnchor item={l} english={c.english} /></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 grid gap-2 t-small muted measure">
          <p><LangLink /></p>
          {f.notes.map((n) => <p key={n}>{n}</p>)}
          <p>
            {f.licence} (<a href="/about#credits" hrefLang={lang === "es" ? "en" : undefined}>{f.credits}</a>).{" "}
            <a href="#main">{f.top}</a>
          </p>
        </div>
        <p className="footer-mark mt-16" aria-label="Third Strike">
          {"THIRD".split("").map((c, i) => (
            <span key={`a${i}`} className={["", "c", "p", "", "c"][i]} aria-hidden="true">{c}</span>
          ))}
          <span className="gap" aria-hidden="true" />
          {"STRIKE".split("").map((c, i) => (
            <span key={`b${i}`} className={["p", "", "c", "p", "", "s"][i]} aria-hidden="true">{c}</span>
          ))}
        </p>
      </div>
    </footer>
  );
}
