"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LangLink } from "./LangLink";
import { ShellAnchor } from "./ShellAnchor";
import { ExplainToggle, ThemeToggle } from "./Toggles";
import { SHELL, type Lang } from "./lang";

/** The phone menu: the header's links, the language link and the two switches, in the page's language. */
export function MobileMenu({ lang }: { lang: Lang }) {
  const w = SHELL[lang];
  // The menu belongs to the page it was opened on, so moving to another page closes it.
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenOn((typeof v === "function" ? v(open) : v) ? path : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className="mob-menu">
      <button type="button" className="toggle" aria-expanded={open} aria-controls="mob-sheet" onClick={() => setOpen((o) => !o)}>
        {open ? w.menu.close : w.menu.open}
      </button>
      {open ? (
        <nav className="mob-sheet" id="mob-sheet" aria-label={w.navLabel}>
          {w.nav.map((n) => <ShellAnchor key={n.href} item={n} mark={w.englishMark} />)}
          <LangLink />
          <div className="flex flex-wrap gap-3 mt-4">
            <ExplainToggle lang={lang} />
            <ThemeToggle lang={lang} />
          </div>
        </nav>
      ) : null}
    </div>
  );
}
