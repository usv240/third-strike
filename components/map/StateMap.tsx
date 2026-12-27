"use client";
import Link from "next/link";
import { useState } from "react";
import { SearchBox } from "@/components/search/SearchBox";
import { longDateEs } from "@/lib/explain-es";
import { longDate } from "@/lib/format";
import { SHADE_LABELS, SHADE_LABELS_ES, SOON_DAYS, TILES, shade, stateName, type StateFigure } from "@/lib/state-map";

const n = (x: number) => x.toLocaleString("en-US");
const groups = (x: number) => `${n(x)} ${x === 1 ? "group" : "groups"}`;
const grupos = (x: number) => `${n(x)} ${x === 1 ? "grupo" : "grupos"}`;

export function StateMap({ figures, start = "GA", lang = "en" }: { figures: StateFigure[]; start?: string; lang?: "en" | "es" }) {
  const es = lang === "es";
  const [state, setState] = useState(start);
  const by = new Map(figures.map((f) => [f.state, f]));
  const f = by.get(state) ?? figures[0];
  const name = stateName(f.state, lang);

  // On a phone the figures sit above the map, so a press on a square changes something in view.
  return (
    <div className="tilemap-wrap">
      <div className="tilemap-panel" aria-live="polite">
        <h2 className="text-3xl font-black tracking-tight">{name}</h2>
        {es ? (
          <p className="t-lead mt-4">
            A <strong className="tnum">{grupos(f.two)}</strong> les faltan dos años. Son el {f.share.toFixed(1)}% de los {n(f.inFile)} grupos
            que el archivo del IRS tiene allí.
          </p>
        ) : (
          <p className="t-lead mt-4">
            <strong className="tnum">{groups(f.two)}</strong> with two years missing. That is {f.share.toFixed(1)}% of the {n(f.inFile)} groups
            the IRS file lists there.
          </p>
        )}
        {f.next ? (
          es ? (
            <p className="mt-4">
              El próximo último día es el <strong>{longDateEs(f.next.day)}</strong>, para {grupos(f.next.groups)}. En los próximos {SOON_DAYS} días
              la fecha llega para {n(f.soon)}.
            </p>
          ) : (
            <p className="mt-4">
              The next last day is <strong>{longDate(f.next.day)}</strong>, for {groups(f.next.groups)}. In the next {SOON_DAYS} days
              the date comes up for {n(f.soon)}.
            </p>
          )
        ) : null}
      </div>
      <div className="tilemap-main">
        <fieldset className="tilemap">
          <legend className="sr-only">{es ? "Elija un estado" : "Choose a state"}</legend>
          {TILES.map((t) => {
            const x = by.get(t.state);
            if (!x) return null;
            const label = `${stateName(t.state, lang)}, ${x.share.toFixed(1)}%`;
            return (
              <label key={t.state} className="tile" data-shade={shade(x.share)} style={{ gridRow: t.row, gridColumn: t.col }} title={label}>
                <input type="radio" name="state" value={t.state} checked={state === t.state} onChange={() => setState(t.state)} className="sr-only" aria-label={label} />
                <span aria-hidden="true">{t.state}</span>
              </label>
            );
          })}
        </fieldset>
        <ul className="tilemap-key" aria-label={es ? "Parte de los grupos del estado a los que les faltan dos años" : "Share of the state's groups with two years missing"}>
          {(es ? SHADE_LABELS_ES : SHADE_LABELS).map((label, i) => (
            <li key={label}><span className="tile-key" data-shade={i} aria-hidden="true" />{label}</li>
          ))}
        </ul>
      </div>
      <div className="tilemap-find">
        <SearchBox key={f.state} id="map-search" lang={lang} inState={f.state} label={es ? `Busque un grupo de ${name}` : `Find a group in ${name}`} />
        {es ? null : <p className="mt-4"><Link href="/for-districts">Gather a district&apos;s groups by ZIP code</Link></p>}
      </div>
    </div>
  );
}
