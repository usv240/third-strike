"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * Detail that a phone shows on request and a wider screen always shows. The hiding is CSS alone (.phone-fold in
 * globals.css, narrow screens with scripting on), so the text is in the page for a search engine, a print-out and a
 * browser without JavaScript.
 */
export function PhoneFold({ label, children }: { /** What the button shows, as in "the routes, one by one". */ label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="phone-fold" data-open={open || undefined}>
      <button type="button" className="link-btn phone-fold-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {open ? "Hide" : "Show"} {label}
      </button>
      <div id={id} className="phone-fold-body">{children}</div>
    </div>
  );
}
