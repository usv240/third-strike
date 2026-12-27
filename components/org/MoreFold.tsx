"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/**
 * One control for everything past the four things a volunteer needs: the day, the steps, taking it with you and
 * handing it over. The parts stay in the page, so a link to one of them (the tour's "second opinion", the steps'
 * "your e-Postcard answers") opens the fold and lands on it, and the year strip still prints.
 */
export function MoreFold({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const holds = (hash: string) => {
      const id = decodeURIComponent(hash.replace(/^#/, ""));
      const target = id ? document.getElementById(id) : null;
      return target && body.current?.contains(target) ? target : null;
    };
    // A page opened at one of the parts: the style sheet already shows it, and the button now says so.
    const arrive = () => {
      const target = holds(location.hash);
      if (!target) return;
      setOpen(true);
      requestAnimationFrame(() => target.scrollIntoView());
    };
    // A link on this page to one of the parts: open first, so the browser has somewhere to scroll to.
    const follow = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.origin !== location.origin || a.pathname !== location.pathname || !holds(a.hash)) return;
      flushSync(() => setOpen(true));
    };
    arrive();
    window.addEventListener("hashchange", arrive);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("hashchange", arrive);
      document.removeEventListener("click", follow, true);
    };
  }, []);

  return (
    <div className="more">
      <button type="button" className="more-toggle" aria-expanded={open} aria-controls="more-body" onClick={() => setOpen((o) => !o)}>
        <span>
          {label}
          <span className="more-hint">{hint}</span>
        </span>
        <span className="more-sign" aria-hidden="true" />
      </button>
      <div id="more-body" className="more-body" data-open={open}>
        {children}
      </div>
    </div>
  );
}
