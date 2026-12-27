import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { StateMap } from "@/components/map/StateMap";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { longDate, todayET } from "@/lib/format";
import { latestRelease } from "@/lib/release";
import { SOON_DAYS, figures } from "@/lib/state-map";
import { stateDates } from "@/lib/state-map-store";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "State by state",
  description: "How many groups in each state have two yearly IRS forms missing, and the next day one of them has to file by.",
};

const n = (x: number) => x.toLocaleString("en-US");

export default async function MapPage() {
  const [rows, release] = await Promise.all([stateDates().catch(() => []), latestRelease().catch(() => null)]);
  const all = figures(rows, todayET());
  const total = all.reduce((sum, f) => sum + f.two, 0);
  const soon = all.reduce((sum, f) => sum + f.soon, 0);

  return (
    <>
      <header className="wrap read-head">
        <h1 className="t-head read-title">One form from losing their status</h1>
        <p className="t-lead measure mt-6">
          {all.length ? (
            <>
              {n(total)} groups in the 50 states, DC and Puerto Rico have two yearly forms missing. For {n(soon)} of them the last day to
              file falls in the next {SOON_DAYS} days. Pick a state.
            </>
          ) : (
            <>The state counts are resting for a moment. <Link href="/check">Checking one group</Link> still works.</>
          )}
          <InfoButton id="map.share" />
        </p>
      </header>
      {all.length ? (
        <div className="wrap list-wrap">
          <StateMap figures={all} />
          <section aria-labelledby="map-table-h" className="list-step">
            <h2 id="map-table-h" className="list-h">Every state in a table</h2>
            <div className="tilemap-table">
              <table className="table tnum">
                <thead>
                  <tr>
                    <th scope="col">State</th><th scope="col">Two years missing</th><th scope="col">Share of its groups</th>
                    <th scope="col">Next last day</th><th scope="col">Next {SOON_DAYS} days</th>
                  </tr>
                </thead>
                <tbody>
                  {all.map((f) => (
                    <tr key={f.state}>
                      <th scope="row">{f.name}</th><td>{n(f.two)}</td><td>{f.share.toFixed(1)}%</td>
                      <td>{f.next ? longDate(f.next.day) : "None ahead"}</td><td>{n(f.soon)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="t-small muted mt-6 measure">
              {release ? <>From the IRS files as of {longDate(release.as_of)}. </> : null}
              The files run a few weeks behind, so some of these groups have filed since. The share is counted against every group the IRS
              file lists in the state, including those with no yearly form to file. <Link href="/proof/method">Method and limits</Link>
            </p>
          </section>
        </div>
      ) : null}
      <BuiltWith extra="the state counts, added up once in Postgres for each IRS file and kept for every visitor" />
    </>
  );
}
