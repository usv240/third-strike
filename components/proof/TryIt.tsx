"use client";

import { useState } from "react";

type Row = { ein: number; latest: number; last_day: string; outcome: string };
type Test = { snapshot: string; as_of: string; window_end: string; flagged: number; rows: Row[] };

const day = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const ein = (n: number) => { const s = String(n).padStart(9, "0"); return `${s.slice(0, 2)}-${s.slice(2)}`; };
const period = (p: number) => `${String(p % 100).padStart(2, "0")}/${Math.floor(p / 100)}`;
const tone = (o: string) => (o.startsWith("Cancelled") ? "s-cancelled" : o === "Filed in time" ? "s-good" : "s-one");

export function TryIt({ tests }: { tests: Test[] }) {
  const [i, setI] = useState(0);
  const t = tests[i];
  const counts = t.rows.reduce<Record<string, number>>((m, r) => ((m[r.outcome] = (m[r.outcome] ?? 0) + 1), m), {});
  return (
    <div>
      <div className="seg-control" role="radiogroup" aria-label="Test snapshot">
        {tests.map((x, k) => (
          <button key={x.snapshot} type="button" role="radio" aria-checked={k === i} className={k === i ? "on" : ""} onClick={() => setI(k)}>
            {x.snapshot} files
          </button>
        ))}
      </div>
      <p className="mt-4">
        Of {t.flagged.toLocaleString("en-US")} Georgia groups flagged on the {t.snapshot} file, here are {t.rows.length} picked at random, with the
        last day Third Strike predicted and what the later IRS files show. In this sample:{" "}
        {Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join("; ")}.
      </p>
      <div className="table-scroll mt-4">
        <table className="table try-table">
          <thead>
            <tr><th scope="col">EIN</th><th scope="col" className="hide-sm">Latest form on file</th><th scope="col">Predicted last day</th><th scope="col">What happened</th></tr>
          </thead>
          <tbody>
            {t.rows.map((r) => (
              <tr key={r.ein}>
                <td data-label="EIN" className="tnum">{ein(r.ein)}</td>
                <td className="tnum hide-sm">{period(r.latest)}</td>
                <td data-label="Predicted last day" className="tnum">{day(r.last_day)}</td>
                <td data-label="What happened"><span className={`tag ${tone(r.outcome)}`}>{r.outcome}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t-small muted mt-3">Names hidden; EINs and outcomes are public IRS records. Look any EIN up on the IRS Tax Exempt Organization Search.</p>
    </div>
  );
}
