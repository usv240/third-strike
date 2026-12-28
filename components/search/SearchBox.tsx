"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InfoButton } from "@/components/info/InfoButton";
import type { InfoId } from "@/content/info";
import { clearPick } from "@/lib/match-confidence";
import { useEarlyText } from "@/lib/use-early-text";

type Hit = {
  ein: number; display_name: string; name: string; city: string | null; state: string | null; status: string;
  matched?: "ein" | "words" | "close"; sim?: number;
};
const PAPER: Record<string, string> = {
  one: "s-one", two: "s-two", two_recent: "s-two", three_pending: "s-cancelled", unclear: "s-none", revoked: "s-cancelled", revoked_window: "s-cancelled", not_required: "s-none",
};

/** Every word of the box, in the two languages of the site. A Spanish search opens the group's Spanish page. */
const WORDS = {
  en: {
    label: "Your group's name, school or EIN", check: "Check", list: "Matching groups", info: "hero.search" as InfoId, path: "/org/",
    good: "All good",
    tag: {
      one: "1 year missing", two: "2 years missing", two_recent: "2 years missing", three_pending: "Last day passed", unclear: "Check the IRS record",
      revoked: "Cancelled", revoked_window: "Cancelled", not_required: "No yearly form needed",
    } as Record<string, string>,
    none: "No match among the groups loaded. Try the EIN, or fewer words such as the school's name. Every Georgia group is loaded, and in other states the school groups, youth leagues and groups close to their date; any group can work out its date on the Check page.",
    matches: (n: number) => `${n} ${n === 1 ? "match" : "matches"}`,
    short: "Type a name, a school or an EIN.",
    letters: "That search could not run. Try plain letters and numbers.",
    offline: "That search could not run. Check the connection and try again.",
    error: (said: string, _rests: boolean) => said,
    closest: "No clear match. The closest group is in the list: pick it if it is yours, or add the city or the EIN.",
    twins: (n: number) => `${n} groups come close, some with the same name. Pick yours by its city and state, or add the city or the EIN.`,
    several: (n: number) => `${n} groups come close. Pick yours from the list, or add the city or the EIN.`,
  },
  es: {
    label: "El nombre de su grupo, su escuela o su EIN", check: "Buscar", list: "Grupos que se parecen", info: "es.search" as InfoId, path: "/es/org/",
    good: "Todo en orden",
    tag: {
      one: "Falta 1 año", two: "Faltan 2 años", two_recent: "Faltan 2 años", three_pending: "Plazo vencido", unclear: "Revise el registro",
      revoked: "Cancelado", revoked_window: "Cancelado", not_required: "Sin formulario anual",
    } as Record<string, string>,
    none: "Ningún grupo cargado se parece. Pruebe con el EIN o con menos palabras, como el nombre de la escuela. Están cargados todos los grupos de Georgia y, en los demás estados, los grupos escolares, las ligas juveniles y los grupos cercanos a su fecha límite.",
    matches: (n: number) => `${n} ${n === 1 ? "grupo se parece" : "grupos se parecen"}`,
    short: "Escriba un nombre, una escuela o un EIN.",
    letters: "Esa búsqueda no se pudo hacer. Pruebe solo con letras y números.",
    offline: "Esa búsqueda no se pudo hacer. Revise la conexión y pruebe otra vez.",
    error: (_said: string, rests: boolean) =>
      rests ? "La búsqueda descansa un momento. Pruebe otra vez." : "Esa búsqueda abarca demasiados grupos. Añada una palabra, como la escuela o la ciudad.",
    closest: "Ninguno coincide del todo. El grupo más parecido está en la lista: elíjalo si es el suyo, o añada la ciudad o el EIN.",
    twins: (n: number) => `${n} grupos se parecen, algunos con el mismo nombre. Elija el suyo por su ciudad y su estado, o añada la ciudad o el EIN.`,
    several: (n: number) => `${n} grupos se parecen. Elija el suyo de la lista, o añada la ciudad o el EIN.`,
  },
};
const slug = (ein: number) => (ein === 1234567 ? "sample" : String(ein).padStart(9, "0"));
// A typed EIN, with or without the dash: Enter opens that group's page straight away, with no search in between.
const EIN = /^\d{2}[- ]?\d{7}$/;

/** Combobox search: type a name, school or EIN; arrow keys move, Enter opens. */
export function SearchBox({ autoFocus = false, label, id, lang = "en", inState }: { autoFocus?: boolean; label?: string; id?: string; lang?: "en" | "es"; /** A state code: the words are searched in that state first. */ inState?: string }) {
  const w = WORDS[lang];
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
  // True while Check is waiting for the visitor to pick from the list, so the message reads as the next step, not a note.
  const [needPick, setNeedPick] = useState(false);
  const msg = short ? hint : foundMsg;
  const listId = useId();
  const autoId = useId();
  const inputId = id ?? autoId;
  useEarlyText(inputId, setQ);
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
      const r = await fetch(`/api/app/search?q=${encodeURIComponent(inState && !EIN.test(term) ? `${term}, ${inState}` : term)}`, { signal: c.signal });
      // A reply that is not JSON (the firewall turning a request away, for one) still gets a plain message.
      const j = await r.json().catch(() => null);
      if (!j) {
        forTerm.current = "";
        setHits([]);
        setMsg(w.letters);
        return null;
      }
      const res: Hit[] = j.results ?? [];
      forTerm.current = term;
      latest.current = res;
      setHits(res);
      setActive(-1);
      setOpen(true);
      setMsg(j.error ? w.error(j.error, !r.ok) : res.length ? w.matches(res.length) : w.none);
      return res;
    } catch (e) {
      if ((e as { name?: string }).name !== "AbortError") setMsg(w.offline);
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
    // The words of the box are fixed for the life of the page, so only the typed text starts a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const go = (h: Hit) => router.push(`${w.path}${slug(h.ein)}`);

  /** Enter or Check opens a group only when the match is clear; otherwise the list stays open to pick from. */
  async function submit() {
    const term = q.trim();
    if (active >= 0 && hits[active] && forTerm.current === term) return go(hits[active]);
    if (term.length < 2) return setHint(w.short);
    if (EIN.test(term)) return router.push(`${w.path}${slug(Number(term.replace(/\D/g, "")))}`);
    const res =
      forTerm.current === term ? latest.current
      : pending.current?.term === term ? ((await pending.current.p) ?? (forTerm.current === term ? latest.current : await load(term)))
      : await (pending.current = { term, p: load(term) }).p;
    if (!res) return;
    const top = res[0];
    if (!top) {
      input.current?.focus();
      return setMsg(w.none);
    }
    // A group opens on its own only when its name accounts for what was typed; a hit that matched through its city,
    // or one of several with the same name, stays in the list to pick from.
    const pick = clearPick(term, res);
    if (pick.hit) return go(pick.hit);
    keepOpen();
    setNeedPick(true);
    setMsg(res.length === 1 ? w.closest : pick.why === "twins" ? w.twins(res.length) : w.several(res.length));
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
          onChange={(e) => { setQ(e.target.value); setHint(""); setNeedPick(false); }}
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
        <button className="btn btn-primary" type="submit">{w.check}</button>
        {open && hits.length > 0 ? (
          <ul className="search-list" id={listId} role="listbox" aria-label={w.list}>
            {hits.map((h, i) => (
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
                  <span className={`tag ${PAPER[h.status] ?? "s-good"}`}>{w.tag[h.status] ?? w.good}</span>
                </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="search-label">
        <label htmlFor={inputId}>{label ?? w.label}</label>
        <InfoButton id={w.info} />
      </div>
      <p className={`mt-2 ${needPick ? "search-need" : "t-small muted"}`} aria-live="polite">{msg}</p>
    </form>
  );
}
