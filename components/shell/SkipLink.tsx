"use client";
import { usePathname } from "next/navigation";
import { SHELL, langOf } from "./lang";

/** The first stop for the keyboard. On the home page it leads straight to the group search, the one thing most visitors came for. */
export function SkipLink() {
  const path = usePathname();
  const lang = langOf(path);
  return (
    <>
      {path === "/" ? <a className="skip-link" href="#check-search">Skip to the group search</a> : null}
      <a className="skip-link" href="#main" lang={lang === "es" ? "es" : undefined}>{SHELL[lang].skip}</a>
    </>
  );
}
