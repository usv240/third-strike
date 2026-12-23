"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InfoButton } from "@/components/info/InfoButton";

type Hit = {
  ein: number; display_name: string; name: string; city: string | null; state: string | null; status: string;
  matched?: "ein" | "words" | "close"; sim?: number;
};
const TAG: Record<string, [string, string]> = {
  one: ["1 year missing", "s-one"], two: ["2 years missing", "s-two"], two_recent: ["2 years missing", "s-two"],
  three_pending: ["Last day passed", "s-cancelled"], unclear: ["Check the IRS record", "s-none"], revoked: ["Cancelled", "s-cancelled"], revoked_window: ["Cancelled", "s-cancelled"],
  not_required: ["No yearly form needed", "s-none"],
};
const NONE = "No match among the groups loaded. Try the EIN, or fewer words such as the school's name. Every Georgia group is loaded, and in other states the school groups, youth leagues and groups close to their date; any group can work out its date on the Check page.";
const slug = (ein: number) => (ein === 1234567 ? "sample" : String(ein).padStart(9, "0"));
// A typed EIN, with or without the dash: Enter opens that group's page straight away, with no search in between.
const EIN = /^\d{2}[- ]?\d{7}$/;

/** Combobox search: type a name, school or EIN; arrow keys move, Enter opens. */
export function SearchBox({ autoFocus = false, label = "Your group's name, school or EIN", id }: { autoFocus?: boolean; label?: string; id?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [foundMsg, setMsg] = useState("");
  // Under two characters there is nothing to show, so the last results and message are hidden rather than cleared.
  const short = q.trim().length < 2;
  const hits = short ? [] : found;
  // A prompt set by pressing Check on a short or empty box stays until the visitor types again.
  const [hint, setHint] = useState("");
  const msg = short ? hint : foundMsg;
  const listId = useId();
  const autoId = useId();
  const inputId = id ?? autoId;
  const ctrl = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Pressing Check takes focus from the box for a moment; this timer would then close the list the press just opened.
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepOpen = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
    setOpen(true);
    input.current?.focus();
  };

  const forTerm = useRef("");
  const asked = useRef("");
  // The latest results and the search in flight, read by Enter so it never acts on an older list or cancels its own search.
  const latest = useRef<Hit[]>([]);
  const pending = useRef<{ term: string; p: Promise<Hit[] | null> } | null>(null);

  async function load(term: string): Promise<Hit[] | null> {
    asked.current = term;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    try {
      const r = await fetch(`/api/app/search?q=${encodeURIComponent(term)}`, { signal: c.signal });
      // A reply that is not JSON (the firewall turning a request away, for one) still gets a plain message.
      const j = await r.json().catch(() => null);
      if (!j) {
        forTerm.current = "";
        setHits([]);
        setMsg("That search could not run. Try plain letters and numbers.");
        return null;
      }
      const res: Hit[] = j.results ?? [];
      forTerm.current = term;
      latest.current = res;
      setHits(res);
      setActive(-1);
      setOpen(true);
      setMsg(j.error ?? (res.length ? `${res.length} ${res.length === 1 ? "match" : "matches"}` : NONE));
      return res;
    } catch (e) {
      if ((e as { name?: string }).name !== "AbortError") setMsg("That search could not run. Check the connection and try again.");
      return null; // aborted by a newer search, or the request did not reach the site
    }
  }

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    // Skip when Enter already asked for this exact text, so its message is not replaced.
    const t = setTimeout(() => {
      if (asked.current !== term) pending.current = { term, p: load(term) };
    }, 160);
    return () => clearTimeout(t);
  }, [q]);

  const go = (h: Hit) => router.push(`/org/${slug(h.ein)}`);

  /** Enter or Check opens a group only when the match is clear; otherwise the list stays open to pick from. */
  async function submit() {
    const term = q.trim();
    if (active >= 0 && hits[active] && forTerm.current === term) return go(hits[active]);
    if (term.length < 2) return setHint("Type a name, a school or an EIN.");
    if (EIN.test(term)) return router.push(`/org/${slug(Number(term.replace(/\D/g, "")))}`);
    const res =
      forTerm.current === term ? latest.current
      : pending.current?.term === term ? ((await pending.current.p) ?? (forTerm.current === term ? latest.current : await load(term)))
      : await (pending.current = { term, p: load(term) }).p;
    if (!res) return;
    const top = res[0];
    if (!top) {
      input.current?.focus();
      return setMsg(NONE);
    }
    // Several groups can share a name (a Lincoln Elementary PTA in many states), so a twin keeps the list open.
    const name = (h: Hit) => h.display_name.trim().toLowerCase();
    // A group whose name is exactly what was typed is the one meant, wherever it sits in the list. Two of them keep the list open.
    const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const exact = res.filter((h) => plain(h.display_name) === plain(term));
    if (exact.length === 1) return go(exact[0]);
    // A twin counts only when it matched as well as the top one: once the city is typed, only that city's group matches every word.
    const twin = exact.length > 1 || res.slice(1).some((h) => h.matched === top.matched && name(h) === name(top));
    const clear =
      top.matched === "ein" ||
      !twin && (
      (top.matched === "words" && (res.length === 1 || (top.sim ?? 0) >= 0.8 || res[1]?.matched !== "words")) ||
      ((top.sim ?? 0) >= 0.75 && (top.sim ?? 0) - (res[1]?.sim ?? 0) >= 0.2));
    if (clear) return go(top);
    keepOpen();
    setMsg(res.length === 1
      ? "No clear match. The closest group is in the list: pick it if it is yours, or add the city or the EIN."
      : twin
        ? `${res.length} groups come close, some with the same name. Pick yours by its city and state, or add the city or the EIN.`
        : `${res.length} groups come close. Pick yours from the list, or add the city or the EIN.`);
  }

  return (
    <form
      role="search"
      className="search-form"
      // With scripts off the form goes to a page that runs the same search on the server.
      action="/check/results"
      method="get"
      onSubmit={(e) => { e.preventDefault(); void submit(); }}
    >
      {/* The row comes first in the page so Tab reaches the box before the "i" button; CSS shows the label above it. */}
      <div className="search-row">
        <input
          id={inputId}
          ref={input}
          className="search-input"
          type="search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder="Oak Grove PTA"
          value={q}
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => { setQ(e.target.value); setHint(""); }}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={(e) => {
            // Focus moving to the Check button keeps the list; anywhere else closes it.
            if ((e.relatedTarget as HTMLButtonElement | null)?.type === "submit" && e.currentTarget.form?.contains(e.relatedTarget)) return;
            closing.current = setTimeout(() => setOpen(false), 120);
          }}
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
                      {[h.city, h.state].filter(Boolean).join(", ")}, EIN {String(h.ein).padStart(9, "0").replace(/^(\d\d)/, "$1-")}
                    </span>
                  </span>
                  <span className={`tag ${cls}`}>{label}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      <div className="search-label">
        <label htmlFor={inputId}>{label}</label>
        <InfoButton id="hero.search" />
      </div>
      <p className="t-small muted mt-2" aria-live="polite">{msg}</p>
    </form>
  );
}
