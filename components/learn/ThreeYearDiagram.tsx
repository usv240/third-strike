"use client";

import { useState } from "react";

// A calendar-year group whose last yearly form covered 2023. Its next three forms are due
// May 15 of 2025, 2026 and 2027. Drag "today" and the carbon copy changes colour.
const START = { y: 2025, m: 1 };
const MONTHS = 36;
const DUES = [
  { label: "May 15, 2025", index: 4, year: 2024 },
  { label: "May 15, 2026", index: 16, year: 2025 },
  { label: "May 15, 2027", index: 28, year: 2026 },
];

const STATES = [
  { cls: "s-good", status: "All good", line: "The 2023 form is on file. The next one is due May 15, 2025." },
  { cls: "s-one", status: "1 year missing", line: "The 2024 form was due May 15, 2025. A reminder letter goes to the address on file." },
  { cls: "s-two", status: "2 years missing", line: "Filing by May 17, 2027 resets the count. This is when Third Strike shows the date." },
  { cls: "s-cancelled", status: "Cancelled", line: "Status ended on May 15, 2027, the due date of the third missing form. The group can apply again." },
];

function monthLabel(i: number) {
  const m = ((START.m - 1 + i) % 12) + 1;
  const y = START.y + Math.floor((START.m - 1 + i) / 12);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
}

export function ThreeYearDiagram() {
  const [t, setT] = useState(10);
  // A due date counts as missed once its month has passed (May 15 sits mid-month).
  const missed = DUES.filter((d) => t > d.index).length;
  const s = STATES[missed];
  return (
    <figure className="diagram" aria-labelledby="diagram-cap" data-reveal>
      <div className={`diagram-card ${s.cls}`} aria-live="polite">
        <p className="diagram-status">{s.status}</p>
        <p className="t-small mt-2">As of {monthLabel(t)}</p>
        <p className="mt-2">{s.line}</p>
        <div className="marks mt-4" aria-hidden="true">
          {DUES.map((d, i) => <span key={d.label} className={i < missed ? "on" : ""} />)}
        </div>
      </div>
      <div className="diagram-track">
        <label htmlFor="today" className="font-medium">Move today</label>
        <input
          id="today"
          type="range"
          min={0}
          max={MONTHS - 1}
          value={t}
          onChange={(e) => setT(Number(e.target.value))}
          aria-valuetext={`${monthLabel(t)}: ${s.status}`}
        />
        <ol className="diagram-dues" aria-label="Due dates">
          {DUES.map((d) => (
            <li key={d.label} style={{ left: `${(d.index / (MONTHS - 1)) * 100}%` }}>
              <span>{d.label}</span>
            </li>
          ))}
        </ol>
      </div>
      <figcaption id="diagram-cap" className="t-small muted mt-4">
        Text version: a group that filed for 2023 shows All good until May 15, 2025; then 1 year missing; from May 15, 2026,
        2 years missing; and on May 15, 2027, with the third form missing, its status is cancelled. Use the arrow keys on the
        slider to move one month at a time.
      </figcaption>
    </figure>
  );
}
