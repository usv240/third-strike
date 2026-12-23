"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { ListChecker, type ListSeed } from "@/components/list/ListChecker";

type Group = { name: string; city: string; zip: string; ein: string; kind: string; sure: boolean };

/** Type the ZIP codes a district serves; get every school parent group and booster there, checked one by one. */
export function DistrictBuilder({ sampleZips }: { sampleZips: string[] }) {
  const [zips, setZips] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ zips: string[]; skipped?: string[]; empty?: string[]; groups: Group[] } | null>(null);
  const [seed, setSeed] = useState<{ key: string; seed: ListSeed } | null>(null);

  async function gather(text: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/app/district?zips=${encodeURIComponent(text)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setFound(d);
      setSeed(d.groups.length ? { key: d.zips.join(","), seed: { title: `School groups in ${d.zips.length} ZIP codes`, rows: d.groups } } : null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "The connection dropped. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const kinds = found
    ? Object.entries(found.groups.reduce<Record<string, number>>((m, g) => ({ ...m, [g.kind]: (m[g.kind] ?? 0) + 1 }), {}))
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${n} ${k}`)
        .join(", ")
    : "";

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
              <strong className="tnum">{found.groups.length.toLocaleString()}</strong> school group{found.groups.length === 1 ? "" : "s"} in{" "}
              {found.zips.length} ZIP code{found.zips.length === 1 ? "" : "s"}
            </p>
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
                  <span className="tnum">{found.groups.filter((g) => g.sure).length}</span> read clearly as school groups and start ticked below. The other{" "}
                  <span className="tnum">{found.groups.filter((g) => !g.sure).length}</span> could be a church team, a city league or a fund for another cause, so they start unticked for you to decide.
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
