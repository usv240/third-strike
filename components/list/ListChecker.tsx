"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { looksLikeEin } from "@/lib/format";
import { guessMapping, parseDelimited, parsePasted, parseXlsx, toCsv, type Mapping, type Sheet } from "@/lib/sheet";

type ApiOrg = {
  ein: string; name: string; city: string | null; state: string | null; visible_status: string; status_label: string;
  missing_years: number; filing: { file_by: string | null; required_form: string; days_left: number | null; opens_on: string | null; open_now: boolean | null };
  links: { page: string; calendar: string | null };
};
type Res = { confidence: "exact" | "high" | "medium" | "low" | "none"; match: ApiOrg | null; candidates: ApiOrg[] };
type Row = { input: string[]; res: Res | null; picked: string | null; keep: boolean };
type Preset = { id: string; title: string; what: string };

const CHUNK = 50;
const MAX_ROWS = 3000;
const FILTERS = [
  { id: "all", label: "All" },
  { id: "two_years_missing", label: "2 years missing" },
  { id: "one_year_missing", label: "1 year missing" },
  { id: "last_day_passed", label: "Last day passed" },
  { id: "check_irs_record", label: "Check the IRS record" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all_good", label: "All good" },
  { id: "no_form_needed", label: "No form needed" },
  { id: "pick", label: "Pick the right group" },
  { id: "none", label: "Not found" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

const PAPER: Record<string, string> = {
  all_good: "s-good", one_year_missing: "s-one", two_years_missing: "s-two", last_day_passed: "s-cancelled", cancelled: "s-cancelled", no_form_needed: "s-none",
};

function longDate(d: string | null): string {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

function chosen(r: Row): ApiOrg | null {
  if (!r.res) return null;
  if (r.picked) return [r.res.match, ...r.res.candidates].find((o) => o?.ein === r.picked) ?? null;
  return r.res.match;
}

function needsPick(r: Row): boolean {
  return !!r.res && !r.picked && r.res.candidates.length > 0 && (r.res.confidence === "medium" || r.res.confidence === "low");
}

/** A list handed in ready-made (the school districts page): the add and column steps are skipped and the check starts at once. */
// Each seeded row says whether it reads clearly as a school group ("sure"); the rest start unticked, for the office to decide.
export type ListSeed = { title: string; rows: { name: string; city: string; state?: string; ein: string; kind?: string; sure?: boolean }[] };

// Seeded lists are shown most urgent first, so the groups that need a call this month sit at the top.
const URGENCY: Record<string, number> = { two_years_missing: 0, one_year_missing: 1, last_day_passed: 2, cancelled: 3, all_good: 4, no_form_needed: 5 };

export function ListChecker({ presets = [], seed }: { presets?: Preset[]; seed?: ListSeed }) {
  const seedSheet = useMemo<Sheet | null>(() => (seed ? { headers: ["name", "city", "state", "ein"], rows: seed.rows.map((x) => [x.name, x.city, x.state ?? "", x.ein]) } : null), [seed]);
  const [sheet, setSheet] = useState<Sheet | null>(seedSheet);
  const [source, setSource] = useState(seed?.title ?? "");
  const [map, setMap] = useState<Mapping>(seedSheet ? guessMapping(seedSheet) : { name: null, city: null, state: null, ein: null });
  const [paste, setPaste] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterId>("all");
  const [view, setView] = useState<{ id: string; rows: string[][] } | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);
  useEffect(() => {
    if (!seedSheet || seeded.current) return;
    seeded.current = true;
    void check(seedSheet, guessMapping(seedSheet));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedSheet]);

  function load(s: Sheet, from: string) {
    setError(null);
    if (!s.rows.length) {
      setError("That list looks empty. Each row needs a group's name or EIN.");
      return;
    }
    const capped = s.rows.length > MAX_ROWS ? { ...s, rows: s.rows.slice(0, MAX_ROWS) } : s;
    setSheet(capped);
    setSource(s.rows.length > MAX_ROWS ? `${from} (the first ${MAX_ROWS.toLocaleString()} rows)` : from);
    setMap(guessMapping(capped));
    setRows([]);
    setDone(0);
    setFilter("all");
  }

  async function readFile(f: File) {
    try {
      if (/\.xlsx$/i.test(f.name)) load(await parseXlsx(await f.arrayBuffer()), f.name);
      else if (/\.(csv|tsv|txt)$/i.test(f.name) || f.type.startsWith("text/")) load(parseDelimited(await f.text()), f.name);
      else setError("Please choose a .csv, .tsv, .txt or .xlsx file. Older .xls files can be saved as .xlsx or CSV first.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not read that file. Saving it as CSV usually helps.");
    }
  }

  async function loadPreset(id: string, run: boolean) {
    setError(null);
    try {
      const r = await fetch(`/api/app/presets/${id}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      const s: Sheet = { headers: ["name", "city", "state", "ein"], rows: d.rows.map((x: { name: string; city: string; state?: string; ein: string }) => [x.name, x.city, x.state ?? "", x.ein]) };
      if (!run) {
        setView({ id, rows: s.rows.slice(0, 8) });
        return;
      }
      load(s, d.title);
      if (run) await check(s, guessMapping(s));
    } catch {
      setError("Presets are resting for a moment. Please try again.");
    }
  }

  // With resume, the rows already checked stay as they are and only the rest are sent.
  async function check(s = sheet, m = map, resume = false) {
    if (!s || (m.name === null && m.ein === null)) return;
    setRunning(true);
    setError(null);
    const all: Row[] = resume && rows.length === s.rows.length
      ? [...rows]
      : s.rows.map((r, idx) => ({ input: r, res: null, picked: null, keep: seed ? seed.rows[idx]?.sure ?? true : true }));
    const todo = all.map((r, idx) => (r.res ? -1 : idx)).filter((idx) => idx >= 0);
    setRows([...all]);
    setDone(all.length - todo.length);
    if (!seed) requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    for (let c = 0; c < todo.length; c += CHUNK) {
      const at = todo.slice(c, c + CHUNK);
      const items = at.map((idx) => all[idx]).map((r) => ({
        name: m.name !== null ? (r.input[m.name] ?? "").slice(0, 200) : undefined,
        city: m.city !== null ? (r.input[m.city] ?? "").slice(0, 80) : undefined,
        // A two-letter state keeps a name from matching a namesake in another state.
        state: m.state != null && /^[A-Za-z]{2}$/.test((r.input[m.state] ?? "").trim()) ? r.input[m.state].trim().toUpperCase() : undefined,
        ein: m.ein !== null ? (r.input[m.ein] ?? "").slice(0, 20) : undefined,
      }));
      try {
        const resp = await fetch("/api/app/match", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items }) });
        const d = await resp.json();
        if (!resp.ok) {
          setError(d.error ?? "Matching paused. Please try again.");
          break;
        }
        for (const x of d.results as (Res & { i: number })[]) all[at[x.i]] = { ...all[at[x.i]], res: { confidence: x.confidence, match: x.match, candidates: x.candidates } };
        setRows([...all]);
        setDone(all.length - todo.length + Math.min(todo.length, c + CHUNK));
      } catch {
        setError("The connection dropped. The rows checked so far are below; press Check the list to try again.");
        break;
      }
    }
    setRunning(false);
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) {
      if (!r.res) continue;
      const o = chosen(r);
      const k = needsPick(r) ? "pick" : o ? o.visible_status : "none";
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [rows]);

  const found = rows.filter((r) => chosen(r) && !needsPick(r)).length;
  const checked = rows.filter((r) => r.res).length;
  const rank = (r: Row) => {
    const o = needsPick(r) ? null : chosen(r);
    return o ? URGENCY[o.visible_status] ?? 6 : r.res ? 7 : 8;
  };
  const kept = rows.filter((r) => r.keep);
  const shown = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (seed ? rank(a.r) - rank(b.r) || a.i - b.i : a.i - b.i))
    .filter(({ r }) => {
      if (!r.res) return filter === "all";
      if (filter === "all") return true;
      if (filter === "pick") return needsPick(r);
      const o = chosen(r);
      if (filter === "none") return !o && !needsPick(r);
      return !needsPick(r) && o?.visible_status === filter;
    });
  // Letters go only to confirmed groups: a row that still needs a pick has no letter until someone picks.
  const letters = kept.filter((r) => !needsPick(r)).map(chosen).filter((o): o is ApiOrg => !!o && (o.visible_status === "one_year_missing" || o.visible_status === "two_years_missing"));

  function pick(i: number, ein: string) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, picked: ein } : r)));
  }

  function toggle(i: number, keep: boolean) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, keep } : r)));
  }

  function download() {
    if (!sheet) return;
    const head = [...sheet.headers, "Matched EIN", "Matched name", "Matched city", "Status", "File by", "Match", "Page"];
    // On a seeded list the CSV holds the ticked rows, most urgent first, as on screen.
    const body = (seed ? shown.filter(({ r }) => r.keep).map(({ r }) => r) : rows).map((r) => {
      // A row that still needs a pick leaves the matched columns empty, as the table on screen does.
      const o = needsPick(r) ? null : chosen(r);
      return [...r.input, o?.ein ?? "", o?.name ?? "", o?.city ?? "", o?.status_label ?? (needsPick(r) ? "Pick the right group" : "Not found"), o?.filing.file_by ?? "", r.res?.confidence ?? "", o?.links.page ?? ""];
    });
    const blob = new Blob([toCsv([head, ...body])], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `third-strike-checked-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const colSelect = (key: keyof Mapping, label: string) => (
    <label className="map-field">
      <span className="console-label">{label}</span>
      <select
        className="console-input"
        value={map[key] ?? ""}
        onChange={(e) => setMap({ ...map, [key]: e.target.value === "" ? null : Number(e.target.value) })}
      >
        <option value="">Leave out</option>
        {sheet?.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
      </select>
    </label>
  );

  return (
    <div className="list-tool">
      {seed ? null : (
      <section aria-labelledby="add-h" className="list-step">
        <h2 id="add-h" className="list-h">Add your list<InfoButton id="byod.formats" /></h2>
        <div className="list-add">
          <div
            className={`drop${dragging ? " on" : ""}`}
            data-ui
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) void readFile(f);
            }}
          >
            <p className="font-medium">Drop a CSV or Excel file here</p>
            <button type="button" className="btn btn-secondary mt-4" onClick={() => fileRef.current?.click()}>Choose a file</button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.txt,.xlsx,text/csv"
              className="sr-only"
              aria-label="Choose a CSV or Excel file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
                e.target.value = "";
              }}
            />
            <p className="t-small mt-4">Read on your device. Only the names, cities and EINs are looked up.<InfoButton id="byod.privacy" /></p>
          </div>
          <div className="paste" data-ui>
            <textarea
              id="paste"
              className="console-input"
              rows={7}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={"Lakeside High Band Boosters, Lakeside\nOak Grove Elementary PTA\n00-1234567"}
            />
            <label htmlFor="paste" className="console-label first">Or paste names or EINs, one per line<InfoButton id="byod.paste" /></label>
            <button type="button" className="btn btn-secondary mt-4" disabled={!paste.trim()} onClick={() => {
              try {
                load(parsePasted(paste), "Pasted list");
              } catch (e) {
                setError(e instanceof Error ? e.message : "We could not read that list.");
              }
            }}>
              Use this list
            </button>
          </div>
        </div>
        {error && !rows.length && <p className="list-error" role="alert">{error}</p>}

        <div className="presets" data-ui>
          <h3 className="font-black">Or start from a preset<InfoButton id="presets.what" /></h3>
          <ul>
            {presets.map((p) => (
              <li key={p.id}>
                <div>
                  <p className="font-medium">{p.title}{p.id === "new-groups" && <InfoButton id="presets.new-groups" />}{p.id === "tx-boosters" && <InfoButton id="presets.tx-boosters" />}</p>
                  <p className="t-small">{p.what}</p>
                </div>
                <div className="preset-actions">
                  <button type="button" className="link-btn" onClick={() => (view?.id === p.id ? setView(null) : loadPreset(p.id, false))} aria-expanded={view?.id === p.id}>
                    {view?.id === p.id ? "Hide" : "View"}
                  </button>
                  <a className="link-btn" href={`/api/app/presets/${p.id}.csv`} download>Download CSV</a>
                  <button type="button" className="btn btn-primary" onClick={() => loadPreset(p.id, true)} disabled={running}>Run it</button>
                </div>
                {view?.id === p.id && (
                  <table className="table preset-view">
                    <thead><tr><th scope="col">Name</th><th scope="col">City</th><th scope="col">EIN</th></tr></thead>
                    <tbody>{view.rows.map((r, i) => <tr key={i}><td>{r[0]}</td><td>{r[1]}</td><td className="tnum">{r[2]}</td></tr>)}</tbody>
                  </table>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
      )}

      {sheet && !seed && (
        <section aria-labelledby="map-h" className="list-step">
          <h2 id="map-h" className="list-h">Check the columns<InfoButton id="byod.mapping" /></h2>
          <p className="measure">
            {source}: {sheet.rows.length.toLocaleString()} {sheet.rows.length === 1 ? "row" : "rows"}. We matched the columns from their headers and first rows. Change anything
            as needed.
          </p>
          <div className="map-row">
            {colSelect("name", "Group name")}
            {colSelect("city", "City")}
            {colSelect("state", "State")}
            {colSelect("ein", "EIN")}
          </div>
          <div className="table-wrap" data-ui>
            <table className="table preview">
              <thead><tr>{sheet.headers.map((h, i) => <th key={i} scope="col" className={i === map.name || i === map.city || i === map.state || i === map.ein ? "mapped" : ""}>{h}</th>)}</tr></thead>
              <tbody>{sheet.rows.slice(0, 10).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <button type="button" className="btn btn-primary mt-6" onClick={() => check()} disabled={running || (map.name === null && map.ein === null)}>
            {running ? "Checking" : `Check the list (${sheet.rows.length.toLocaleString()} rows)`}
          </button>
        </section>
      )}

      {rows.length > 0 && (
        <section aria-labelledby="res-h" className="list-step" ref={resultsRef}>
          <h2 id="res-h" className="list-h">Results<InfoButton id="byod.confidence" /></h2>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={done} aria-label="Rows checked">
            <span style={{ transform: `scaleX(${rows.length ? done / rows.length : 0})` }} />
          </div>
          <p className="t-lead mt-4 tnum" aria-live="polite">
            {running
              ? `Checked ${checked.toLocaleString()} of ${rows.length.toLocaleString()}`
              : `${found.toLocaleString()} of ${rows.length.toLocaleString()} groups found${checked < rows.length ? `, ${(rows.length - checked).toLocaleString()} not checked yet` : ""}`}
            <InfoButton id="byod.counts" />
          </p>
          {error && (
            <div className="list-error" role="alert">
              <p>{error}</p>
              {!running && checked < rows.length && (
                <button type="button" className="btn btn-secondary mt-4" onClick={() => check(sheet, map, true)}>
                  Check the {(rows.length - checked).toLocaleString()} rows left
                </button>
              )}
            </div>
          )}
          {seed && !running ? (
            <p className="mt-2">
              <span className="tnum">{kept.length.toLocaleString()}</span> of <span className="tnum">{rows.length.toLocaleString()}</span> ticked for the letters and the CSV.
              Names that read clearly as school groups start ticked; tick any other that belongs, and untick any that does not.
            </p>
          ) : null}

          <div className="seg-control mt-4" role="group" aria-label="Show">
            {FILTERS.filter((f) => f.id === "all" || counts[f.id]).map((f) => (
              <button key={f.id} type="button" className={filter === f.id ? "on" : ""} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label} <span className="tnum">{f.id === "all" ? checked : counts[f.id]}</span>
              </button>
            ))}
          </div>

          <div className="list-actions">
            <span className="btn-with-info"><button type="button" className="btn btn-secondary" onClick={download} disabled={running || !checked}>Download CSV</button><InfoButton id="byod.download" /></span>
            <span className="btn-with-info"><button type="button" className="btn btn-secondary" onClick={() => window.print()} disabled={running || !letters.length}>
              Print {letters.length} reminder letter{letters.length === 1 ? "" : "s"}
            </button>
            <InfoButton id="byod.letters" /></span>
          </div>

          <div className="table-wrap" data-ui>
            <table className="table results">
              <thead>
                <tr>{seed ? <th scope="col">Include</th> : <th scope="col">Your row</th>}<th scope="col">Group in the IRS files</th><th scope="col">Status</th><th scope="col">File by</th></tr>
              </thead>
              <tbody>
                {shown.slice(0, 500).map(({ r, i }) => {
                  const o = chosen(r);
                  const yours = [map.name, map.city, map.ein].filter((c): c is number => c !== null).map((c) => r.input[c]).filter(Boolean).join(", ");
                  return (
                    <tr key={i} className={seed && !r.keep ? "row-out" : undefined}>
                      {seed ? (
                        <td className="include-cell">
                          <input type="checkbox" className="include-box" checked={r.keep} onChange={(e) => toggle(i, e.target.checked)} aria-label={`Include ${seed.rows[i]?.name ?? "this group"}`} />
                        </td>
                      ) : (
                        <td>{yours || <span className="muted">Empty row</span>}</td>
                      )}
                      <td>
                        {!r.res ? <span className="muted">{running ? "Checking" : "Not checked yet"}</span> : needsPick(r) ? (
                          <label className="pick">
                            <span className="font-medium">Pick the right group<InfoButton id="byod.pick" /></span>
                            <select className="console-input" defaultValue="" onChange={(e) => e.target.value && pick(i, e.target.value)}>
                              <option value="">Choose one</option>
                              {r.res.candidates.map((c) => <option key={c.ein} value={c.ein}>{c.name}, {c.city} ({c.ein})</option>)}
                            </select>
                          </label>
                        ) : o ? (
                          <><a href={o.links.page} target="_blank" rel="noopener">{o.name}</a><br /><span className="t-small">{o.city}, EIN {o.ein}{seed?.rows[i]?.kind ? `, ${seed.rows[i].kind}` : ""}</span></>
                        ) : (
                          looksLikeEin(yours) ? (
                            <span>Not among the groups loaded. Outside Georgia that usually means at most one year missing; the IRS search has every group.</span>
                          ) : (
                            <span>Not found. Try the EIN, or the school&apos;s name on its own.</span>
                          )
                        )}
                      </td>
                      <td>{o && !needsPick(r) ? <span className={`tag ${PAPER[o.visible_status] ?? ""}`}>{o.status_label}</span> : null}</td>
                      <td className="tnum">{o && !needsPick(r) && o.filing.file_by && o.visible_status !== "cancelled" && o.visible_status !== "last_day_passed" ? longDate(o.filing.file_by) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {shown.length > 500 && <p className="t-small mt-4">Showing the first 500 rows here. The CSV has all {shown.length.toLocaleString()}.</p>}
        </section>
      )}

      <div className="letters" aria-hidden="true">
        {letters.map((o) => (
          <article key={o.ein} className="letter">
            <p>To the treasurer of {o.name}, {o.city}, {o.state}</p>
            <h2>A friendly reminder about your yearly IRS form</h2>
            <p>
              Public IRS records show {o.missing_years === 2 ? "two recent years" : "one recent year"} without the group&apos;s yearly form
              ({o.filing.required_form}). Filing {o.filing.required_form === "990-N" ? "the free e-Postcard" : `Form ${o.filing.required_form}`}
              {/* With two years missing the next form is the step, and it opens the day after its tax year ends. */}
              {o.missing_years === 2 && o.filing.open_now === false && o.filing.opens_on ? <> from <strong>{longDate(o.filing.opens_on)}</strong></> : null} by{" "}
              <strong>{longDate(o.filing.file_by)}</strong> keeps the group&apos;s tax-exempt status.
              {o.filing.required_form === "990-N" ? " It takes about ten minutes on IRS.gov." : " An IRS-approved e-file provider files it, and Form 8868, filed by the due date, gives six more months."}
            </p>
            <p>The IRS file can run a few weeks behind, so if the group filed recently, thank you, and please set this aside.</p>
            {o.filing.required_form === "990-N" ? (
              <p>Have ready: the EIN ({o.ein}), the tax year dates, and the principal officer&apos;s name and address. Sign in with Login.gov or ID.me on a computer.</p>
            ) : (
              <p>Have ready: the EIN ({o.ein}), the tax year dates, and the group&apos;s income and spending for that year.</p>
            )}
            <p>The group&apos;s page, with every step and a calendar reminder: {o.links.page}</p>
            <p className="letter-foot">From public IRS data, via Third Strike. The IRS makes every decision.</p>
          </article>
        ))}
      </div>
    </div>
  );
}
