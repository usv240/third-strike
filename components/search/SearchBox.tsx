"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InfoButton } from "@/components/info/InfoButton";

type Hit = { ein: number; display_name: string; name: string; city: string | null; state: string | null; status: string };
const TAG: Record<string, [string, string]> = {
  one: ["1 year missing", "s-one"], two: ["2 years missing", "s-two"], two_recent: ["2 years missing", "s-two"],
  three_pending: ["Cancelled", "s-cancelled"], revoked: ["Cancelled", "s-cancelled"], revoked_window: ["Cancelled", "s-cancelled"],
  not_required: ["No yearly form needed", "s-none"],
};
const slug = (ein: number) => (ein === 1234567 ? "sample" : String(ein).padStart(9, "0"));

/** Combobox search: type a name, school or EIN; arrow keys move, Enter opens. */
export function SearchBox({ autoFocus = false, label = "Your group's name, school or EIN" }: { autoFocus?: boolean; label?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [foundMsg, setMsg] = useState("");
  // Under two characters there is nothing to show, so the last results and message are hidden rather than cleared.
  const short = q.trim().length < 2;
  const hits = short ? [] : found;
  const msg = short ? "" : foundMsg;
  const listId = useId();
  const inputId = useId();
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      try {
        const r = await fetch(`/api/app/search?q=${encodeURIComponent(term)}`, { signal: c.signal });
        const j = await r.json();
        setHits(j.results ?? []);
        setActive(-1);
        setOpen(true);
        setMsg(j.error ?? (j.results?.length ? `${j.results.length} matches` : "Try the EIN, or fewer words such as the school's name"));
      } catch { /* aborted */ }
    }, 160);
    return () => clearTimeout(t);
  }, [q]);

  const go = (h: Hit) => router.push(`/org/${slug(h.ein)}`);

  return (
    <form
      role="search"
      onSubmit={(e) => { e.preventDefault(); if (active >= 0 && hits[active]) go(hits[active]); else if (hits[0]) go(hits[0]); }}
    >
      <label htmlFor={inputId} className="search-label">
        {label}
        <InfoButton id="hero.search" />
      </label>
      <div className="search-row">
        <input
          id={inputId}
          className="search-input"
          type="search"
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder="Oak Grove Elementary PTA"
          value={q}
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(hits.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
            else if (e.key === "Escape") setOpen(false);
          }}
        />
        <button className="btn btn-primary" type="submit">Check</button>
        {open && hits.length > 0 ? (
          <ul className="search-list" id={listId} role="listbox" aria-label="Matching groups">
            {hits.map((h, i) => {
              const [label, cls] = TAG[h.status] ?? ["All good", "s-good"];
              return (
                <li
                  key={h.ein}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); go(h); }}
                  onMouseEnter={() => setActive(i)}
                >
                  <span>
                    <strong>{h.display_name}</strong>
                    <span className="t-small muted block">
                      {[h.city, h.state].filter(Boolean).join(", ")} · EIN {String(h.ein).padStart(9, "0").replace(/^(\d\d)/, "$1-")}
                    </span>
                  </span>
                  <span className={`tag ${cls}`}>{label}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      <p className="t-small muted mt-2" aria-live="polite">{msg}</p>
    </form>
  );
}
