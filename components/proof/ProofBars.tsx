import { STATS, fmt, pct } from "@/content/stats";

/** Rule A outcomes per test year: one stacked bar each, then the same numbers as a table. */
export function ProofBars() {
  const rows = STATS.backtest.map((b) => ({
    label: b.snapshot,
    flagged: b.flaggedA,
    onDate: b.onDateA,
    filed: b.filedA,
    other: b.flaggedA - b.onDateA - b.filedA,
  }));
  return (
    <figure className="proof-fig" data-ui="">
      <figcaption className="t-small muted mb-4">
        Rule A only: groups that had filed before, with two missing years and a last day inside each test window (Georgia). The headline figures add rule B, for groups that had never filed.
      </figcaption>
      <div className="grid gap-6">
        {rows.map((r) => (
          <div key={r.label}>
            <p className="font-black">{r.label} file<span className="font-medium muted tnum">, {fmt(r.flagged)} flagged</span></p>
            <div className="bar mt-2" role="img" aria-label={`${r.label}: ${fmt(r.onDate)} cancelled on the predicted date, ${fmt(r.filed)} filed in time, ${fmt(r.other)} other outcomes`}>
              <span className="seg on-date" style={{ flexGrow: r.onDate }} />
              <span className="seg filed" style={{ flexGrow: r.filed }} />
              <span className="seg other" style={{ flexGrow: r.other }} />
            </div>
          </div>
        ))}
      </div>
      <ul className="legend t-small mt-4">
        <li><i className="seg on-date" /> Cancelled on the predicted date</li>
        <li><i className="seg filed" /> Filed in time and kept the status</li>
        <li><i className="seg other" /> Other outcomes</li>
      </ul>
      {/* On the narrowest screens the table can still scroll sideways, so the wrapper takes keyboard focus and has a name. */}
      <div className="table-scroll mt-8" tabIndex={0} role="region" aria-label="Backtest outcomes table"><table className="table tnum">
        <caption className="sr-only">Backtest outcomes by test year</caption>
        <thead>
          <tr><th scope="col">Test</th><th scope="col">Flagged</th><th scope="col">Cancelled on the date</th><th scope="col">Filed in time</th><th scope="col">Other</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="text-left font-medium">{r.label}</th>
              <td>{fmt(r.flagged)}</td>
              <td>{fmt(r.onDate)} ({pct(r.onDate, r.flagged)}%)</td>
              <td>{fmt(r.filed)} ({pct(r.filed, r.flagged)}%)</td>
              <td>{fmt(r.other)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}
