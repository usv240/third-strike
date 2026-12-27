"use client";
import Link from "next/link";
import { useState } from "react";
import { longDate } from "@/lib/format";
import { SHADE_LABELS, SOON_DAYS, TILES, shade, type StateFigure } from "@/lib/state-map";

const n = (x: number) => x.toLocaleString("en-US");
const groups = (x: number) => `${n(x)} ${x === 1 ? "group" : "groups"}`;

export function StateMap({ figures, start = "GA" }: { figures: StateFigure[]; start?: string }) {
  const [state, setState] = useState(start);
  const by = new Map(figures.map((f) => [f.state, f]));
  const f = by.get(state) ?? figures[0];

  return (
    <div className="tilemap-wrap">
      <div>
        <fieldset className="tilemap">
          <legend className="sr-only">Choose a state</legend>
          {TILES.map((t) => {
            const x = by.get(t.state);
            if (!x) return null;
            return (
              <label key={t.state} className="tile" data-shade={shade(x.share)} style={{ gridRow: t.row, gridColumn: t.col }} title={`${x.name}: ${x.share.toFixed(1)}%`}>
                <input
                  type="radio" name="state" value={t.state} checked={state === t.state} onChange={() => setState(t.state)}
                  className="sr-only" aria-label={`${x.name}, ${x.share.toFixed(1)}%`}
                />
                <span aria-hidden="true">{t.state}</span>
              </label>
            );
          })}
        </fieldset>
        <ul className="tilemap-key" aria-label="Share of the state's groups with two years missing">
          {SHADE_LABELS.map((label, i) => (
            <li key={label}><span className="tile-key" data-shade={i} aria-hidden="true" />{label}</li>
          ))}
        </ul>
      </div>
      <div className="tilemap-panel" aria-live="polite">
        <h2 className="text-3xl font-black tracking-tight">{f.name}</h2>
        <p className="t-lead mt-4">
          <strong className="tnum">{groups(f.two)}</strong> with two years missing. That is {f.share.toFixed(1)}% of the {n(f.inFile)} groups
          the IRS file lists there.
        </p>
        {f.next ? (
          <p className="mt-4">
            The next last day is <strong>{longDate(f.next.day)}</strong>, for {groups(f.next.groups)}. In the next {SOON_DAYS} days
            the date comes up for {n(f.soon)}.
          </p>
        ) : null}
        <p className="mt-6"><Link className="btn btn-primary" href="/check">Check a group</Link></p>
        <p className="mt-4"><Link href="/for-districts">Gather a district&apos;s groups by ZIP code</Link></p>
      </div>
    </div>
  );
}
