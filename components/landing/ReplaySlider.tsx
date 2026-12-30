"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { ReplayStop } from "@/lib/replay-stops";

type Props = {
  kind: string;
  stops: ReplayStop[];
  ahead: number;
  late: number;
  lang?: "en" | "es";
};

const WORDS = {
  en: { list: "Three days in the club's IRS record", days: (n: number) => `${n} days` },
  es: { list: "Tres días en el registro del club ante el IRS", days: (n: number) => `${n} días` },
};

/**
 * Three days of one real booster club, as three tabs over a time track drawn to scale. Without JavaScript the tabs and
 * the track are hidden and all three days show as a list, so nothing is lost. Arrow keys, Home and End move between days.
 */
export function ReplaySlider({ kind, stops, ahead, late, lang = "en" }: Props) {
  const [i, setI] = useState(0);
  const [said, setSaid] = useState("");
  const [moved, setMoved] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const w = WORDS[lang];
  const span = ahead + late;
  // Where each day sits on the track, from the IRS file (0) to the posting (1). Drawn to scale, so the short notice and the long wait show.
  const at = [0, ahead / span, 1];

  function pick(k: number, focus = false) {
    const n = (k + stops.length) % stops.length;
    setI(n);
    setMoved(true);
    const s = stops[n];
    setSaid(`${s.tab}. ${s.title}. ${s.card.statusLine}`);
    if (focus) tabs.current[n]?.focus();
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const go: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: stops.length - 1 };
    if (!(e.key in go)) return;
    e.preventDefault();
    pick(go[e.key], true);
  }

  return (
    <div className="replay" data-moved={moved ? "" : undefined} lang={lang}>
      <div role="tablist" aria-label={w.list} className="replay-tabs" onKeyDown={onKey}>
        {stops.map((s, k) => (
          <button
            key={s.id}
            ref={(el) => { tabs.current[k] = el; }}
            type="button"
            role="tab"
            id={`replay-tab-${s.id}`}
            aria-selected={k === i}
            aria-controls={`replay-panel-${s.id}`}
            tabIndex={k === i ? 0 : -1}
            className="replay-tab"
            onClick={() => pick(k)}
          >
            <span className="replay-tab-date tnum">{s.tab}</span>
            <span className="replay-tab-title">{s.title}</span>
          </button>
        ))}
      </div>
      <div className="replay-scale" aria-hidden="true">
        <div className="replay-track">
          <span className="replay-notice" style={{ width: `${(100 * ahead) / span}%` }} />
          {/* The rail is the track's width less the marker's, so translating it by 100% puts the marker flush with the end. */}
          <span className="replay-rail" style={{ transform: `translateX(${at[i] * 100}%)` }}><span className="replay-now" /></span>
        </div>
        <div className="replay-scale-labels t-small tnum">
          <span>{w.days(ahead)}</span>
          <span>{w.days(late)}</span>
        </div>
      </div>
      {stops.map((s, k) => (
        <div
          key={s.id}
          role="tabpanel"
          id={`replay-panel-${s.id}`}
          aria-labelledby={`replay-tab-${s.id}`}
          className="replay-panel"
          data-on={k === i ? "" : undefined}
        >
          <p className="replay-nojs font-black tnum">{s.tab}. {s.title}</p>
          <div className="replay-body">
            <div className={`card ${s.card.paper}`}>
              <p className="name">{kind}</p>
              <p className="status-line">{s.card.statusLine}</p>
              {s.card.dateLabel && s.card.date ? (
                <>
                  <p className="date-label">{s.card.dateLabel}</p>
                  <p className="date tnum">{s.card.date}</p>
                </>
              ) : null}
              <p className="stamp">{s.card.stamp}</p>
            </div>
            <p className="replay-caption">{s.caption}</p>
          </div>
        </div>
      ))}
      <p className="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}
