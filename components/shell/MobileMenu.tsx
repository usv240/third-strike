"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ExplainToggle, ThemeToggle } from "./Toggles";

export function MobileMenu({ nav }: { nav: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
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
