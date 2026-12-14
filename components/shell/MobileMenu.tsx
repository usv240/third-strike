"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ExplainToggle, ThemeToggle } from "./Toggles";

export function MobileMenu({ nav }: { nav: { href: string; label: string }[] }) {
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
        {open ? "Close" : "Menu"}
      </button>
      {open ? (
        <nav className="mob-sheet" id="mob-sheet" aria-label="Main">
          {nav.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
          <Link href="/stack">How it is built</Link>
          <div className="flex flex-wrap gap-3 mt-4">
            <ExplainToggle />
            <ThemeToggle />
          </div>
        </nav>
      ) : null}
    </div>
  );
}
