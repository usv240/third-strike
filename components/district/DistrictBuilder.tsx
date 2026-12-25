"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { ListChecker, type ListSeed } from "@/components/list/ListChecker";
import { useEarlyText } from "@/lib/use-early-text";

type Group = { name: string; city: string; zip: string; ein: string; kind: string; sure: boolean };

/** Type the ZIP codes a district serves; get every school parent group and booster there, checked one by one. */
export function DistrictBuilder({ sampleZips }: { sampleZips: string[] }) {
  const [zips, setZips] = useState("");
  useEarlyText("district-zips", setZips);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // `total` counts every school group in the ZIP codes. `groups` holds them all unless the safety cap was reached, in
  // which case `truncated` is true, `left_out` says how many are missing and `last_zip` is the ZIP code the list reaches.
  const [found, setFound] = useState<{ zips: string[]; skipped?: string[]; empty?: string[]; total?: number; truncated?: boolean; left_out?: number; last_zip?: string | null; groups: Group[] } | null>(null);
  const [seed, setSeed] = useState<{ key: string; seed: ListSeed } | null>(null);

  async function gather(text: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/app/district?zips=${encodeURIComponent(text)}`);
      // The managed firewall answers text that looks like markup or code before the site sees it, and its reply is not JSON.
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.groups) {
        setError(d?.error ?? (r.status === 403
          ? "The site's firewall set that entry aside before the search ran. ZIP codes on their own, such as 30030, 30033, go straight through."
          : "The district list is resting for a moment. Please try again."));
        return;
      }
      setFound(d);
      setSeed(d.groups.length ? { key: d.zips.join(","), seed: { title: `School groups in ${d.zips.length} ZIP codes`, rows: d.groups } } : null);
    } catch {
      setError("The connection dropped. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // Every count below is worked out from all the rows that came back, however many of them the table draws.
  const tally = new Map<string, number>();
  for (const g of found?.groups ?? []) tally.set(g.kind, (tally.get(g.kind) ?? 0) + 1);
  const kinds = [...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n.toLocaleString()} ${k}`).join(", ");
  const total = found ? found.total ?? found.groups.length : 0;
  const sure = found ? found.groups.filter((g) => g.sure).length : 0;

  return (
    <>
      <section aria-labelledby="zips-h" className="list-step">
        <h2 id="zips-h" className="list-h">
          The ZIP codes your schools serve
          <InfoButton id="district.zips" />
        </h2>
        <div className="district-grid">
        <form
          className="district-form"
          data-ui
          onSubmit={(e) => {
            e.preventDefault();
            void gather(zips);
          }}
        >
          <label htmlFor="district-zips" className="console-label">ZIP codes, up to 40</label>
          <textarea
            id="district-zips"
            className="console-input"
            rows={3}
            value={zips}
            onChange={(e) => setZips(e.target.value)}
            placeholder="30030, 30032, 30033"
            inputMode="numeric"
          />
          <div className="district-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !/\d{5}/.test(zips)}>
              {busy ? "Gathering" : "Gather the groups"}
            </button>
            <button
              type="button"
              className="link-btn"
              disabled={busy}
              onClick={() => {
                const s = sampleZips.join(", ");
                setZips(s);
                void gather(s);
              }}
            >
              Try a set of DeKalb County ZIP codes
            </button>
          </div>
          {!error && zips.trim().length >= 5 && !/\d{5}/.test(zips) ? (
            <p className="t-small mt-3" role="status">This tool reads US ZIP codes, five digits each, such as 30030.</p>
          ) : null}
          {error ? <p className="list-error" role="alert">{error}</p> : null}
        </form>
        <div className="district-found" role="status">
        {found ? (
          <>
            <p className="district-count">
              <strong className="tnum">{total.toLocaleString()}</strong> school group{total === 1 ? "" : "s"} in{" "}
              {found.zips.length} ZIP code{found.zips.length === 1 ? "" : "s"}
            </p>
            {found.truncated ? (
              <p className="mt-2">
                Showing the first <span className="tnum">{found.groups.length.toLocaleString()}</span> of <span className="tnum">{total.toLocaleString()}</span> groups, in ZIP code order
                {found.last_zip ? <>; the list reaches ZIP code <span className="tnum">{found.last_zip}</span></> : null}. Two shorter ZIP lists bring in the rest.
              </p>
            ) : null}
            {found.skipped?.length ? (
              <p className="mt-2">
                {found.skipped.length === 1 ? "One entry was" : `${found.skipped.length} entries were`} not a US five-digit ZIP code and {found.skipped.length === 1 ? "was" : "were"} left out: {found.skipped.join(", ")}.
              </p>
            ) : null}
            {found.groups.length > 0 && found.empty?.length ? (
              <p className="mt-2">No school group is on file for {found.empty.join(", ")}. A neighbouring ZIP code may cover those schools.</p>
            ) : null}
            {found.groups.length ? (
              <>
                <p className="mt-2">{kinds}.</p>
                <p className="mt-2">
                  <span className="tnum">{sure.toLocaleString()}</span> read clearly as school groups and start ticked below. The other{" "}
                  <span className="tnum">{(found.groups.length - sure).toLocaleString()}</span> could be a church team, a city league or a fund for another cause, so they start unticked for you to decide.
                  <InfoButton id="district.csv" />
                </p>
              </>
            ) : (
              <p className="mt-2">No school groups are in the IRS files for these ZIP codes. Check the codes, or add the neighbouring ones.</p>
            )}
          </>
        ) : (
          <p className="district-wait">
            The groups appear here with a count by kind: PTAs, PTOs, PTSAs, booster clubs and school foundations. Then each one is checked
            against the IRS file, below.
          </p>
        )}
        </div>
        </div>
      </section>
      {seed ? <ListChecker key={seed.key} seed={seed.seed} /> : null}
    </>
  );
}
