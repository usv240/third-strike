"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { looksLikeEin } from "@/lib/format";
import { guessMapping, parseDelimited, parsePasted, parseXlsx, sendNarrowing, toCsv, type FirstRow, type Mapping, type Sent, type Sheet } from "@/lib/sheet";
import { useEarlyText } from "@/lib/use-early-text";

type ApiOrg = {
  ein: string; name: string; city: string | null; state: string | null; visible_status: string; status_label: string;
  missing_years: number; filing: { file_by: string | null; required_form: string; days_left: number | null; opens_on: string | null; open_now: boolean | null };
  links: { page: string; calendar: string | null };
};
type Res = { confidence: "exact" | "high" | "medium" | "low" | "none"; match: ApiOrg | null; candidates: ApiOrg[] };
// `blocked` marks a row the managed firewall set aside: it was sent, the site never saw it, and it is not sent again.
// `none` marks a row where the visitor said that no group offered is theirs, and `open` one they asked to choose again.
type Row = { input: string[]; res: Res | null; picked: string | null; keep: boolean; blocked?: boolean; none?: boolean; open?: boolean };
type Preset = { id: string; title: string; what: string };
type Item = { name?: string; city?: string; state?: string; ein?: string };
/** Reads the loaded file or paste again with the first row taken the other way. */
type Reader = { from: string; read: (firstRow: FirstRow) => Sheet | Promise<Sheet> };

const CHUNK = 50;
const MAX_ROWS = 3000;
const DROPPED = "The connection dropped. The rows checked so far are below; press Check the list to try again.";
const FIREWALL_HOLD = "The site's firewall is holding requests from this connection for the moment. The rows checked so far are below, and the rest can be checked in a few minutes.";

/** One request to the matcher. The managed firewall answers a row that looks like markup or code before the site sees
 *  it, with a 403 that is not JSON; a dropped connection throws and is left to the caller. */
async function post(items: Item[]): Promise<Sent<Res & { i: number }>> {
  const resp = await fetch("/api/app/match", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items }) });
  const d = await resp.json().catch(() => null);
  if (resp.ok && Array.isArray(d?.results)) return { kind: "ok", results: d.results };
  if (resp.status === 403 && !d?.error) return { kind: "refused" };
  return { kind: "stop", message: d?.error ?? "Matching paused. Please try again." };
}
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
  { id: "blocked", label: "Not checked" },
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

/** The groups a row can be: the match, then the ones that come close, each once. */
function offered(r: Row): ApiOrg[] {
  const all = r.res ? [r.res.match, ...r.res.candidates].filter((o): o is ApiOrg => !!o) : [];
  return all.filter((o, i) => all.findIndex((x) => x.ein === o.ein) === i);
}

function chosen(r: Row): ApiOrg | null {
  if (!r.res || r.none) return null;
  if (r.picked) return offered(r).find((o) => o.ein === r.picked) ?? null;
  return r.res.match;
}

function needsPick(r: Row): boolean {
  if (!r.res || r.none || r.picked) return false;
  return !!r.open || (r.res.candidates.length > 0 && (r.res.confidence === "medium" || r.res.confidence === "low"));
}

/** Focus follows the choice: to Change once a group is picked, back to the first group when the choice reopens. */
const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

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
  useEarlyText("paste", setPaste);
  const [rows, setRows] = useState<Row[]>([]);
  const [reader, setReader] = useState<Reader | null>(null);
  const [showAll, setShowAll] = useState(false);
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

  // `read`, when given, reads the same file or paste again with its first row taken as headings or as a group.
  function load(s: Sheet, from: string, read?: Reader["read"]) {
    setError(null);
    if (!s.rows.length) {
      setError("That list looks empty. Each row needs a group's name or EIN.");
      return;
    }
    const capped = s.rows.length > MAX_ROWS ? { ...s, rows: s.rows.slice(0, MAX_ROWS) } : s;
    setSheet(capped);
    setSource(s.rows.length > MAX_ROWS ? `${from} (the first ${MAX_ROWS.toLocaleString()} rows)` : from);
    setMap(guessMapping(capped));
    setReader(read ? { from, read } : null);
    setRows([]);
    setShowAll(false);
    setFilter("all");
  }

  async function readFile(f: File) {
    try {
      if (/\.xlsx$/i.test(f.name)) {
        const buf = await f.arrayBuffer();
        load(await parseXlsx(buf), f.name, (firstRow) => parseXlsx(buf, firstRow));
      } else if (/\.(csv|tsv|txt)$/i.test(f.name) || f.type.startsWith("text/")) {
        const text = await f.text();
        load(parseDelimited(text), f.name, (firstRow) => parseDelimited(text, firstRow));
      } else setError("Please choose a .csv, .tsv, .txt or .xlsx file. Older .xls files can be saved as .xlsx or CSV first.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not read that file. Saving it as CSV usually helps.");
    }
  }

  // The one-click answer to "First row used as headings": the same list, with that row read the other way.
  async function readFirstRowAs(firstRow: FirstRow) {
    if (!reader) return;
    try {
      load(await reader.read(firstRow), reader.from, reader.read);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not read that list.");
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
    // A row the firewall set aside reads the same on a second try, so a resume leaves it as it is.
    const todo = all.map((r, idx) => (r.res || r.blocked ? -1 : idx)).filter((idx) => idx >= 0);
    setRows([...all]);
    if (!seed) requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    const itemOf = (r: Row): Item => ({
      name: m.name !== null ? (r.input[m.name] ?? "").slice(0, 200) : undefined,
      city: m.city !== null ? (r.input[m.city] ?? "").slice(0, 80) : undefined,
      // A two-letter state keeps a name from matching a namesake in another state.
      state: m.state != null && /^[A-Za-z]{2}$/.test((r.input[m.state] ?? "").trim()) ? r.input[m.state].trim().toUpperCase() : undefined,
      ein: m.ein !== null ? (r.input[m.ein] ?? "").slice(0, 20) : undefined,
    });
    try {
      for (let c = 0; c < todo.length; c += CHUNK) {
        // When the firewall refuses a batch, sendNarrowing halves it down to the row or rows it turned away, marks
        // those and checks the rest. A row passes the route once, so the daily allowance for names counts it once.
        const stop = await sendNarrowing<Res & { i: number }>(todo.slice(c, c + CHUNK), {
          send: async (at) => {
            const items = at.map((idx) => itemOf(all[idx]));
            const out = await post(items);
            // An EIN finds its group on its own, so when a row's name is what the firewall set aside, the EIN goes alone.
            const [only] = items;
            if (out.kind === "refused" && items.length === 1 && looksLikeEin(only.ein) && (only.name || only.city)) return post([{ ein: only.ein }]);
            return out;
          },
          // The sample group's EIN: one index lookup, free of the allowance, with nothing in it for a firewall to mind.
          plainGetsThrough: async () => (await post([{ ein: "sample" }])).kind !== "refused",
          onResults: (at, results) => {
            for (const x of results) all[at[x.i]] = { ...all[at[x.i]], res: { confidence: x.confidence, match: x.match, candidates: x.candidates } };
            setRows([...all]);
          },
          onRefused: (idx) => {
            all[idx] = { ...all[idx], blocked: true };
            setRows([...all]);
          },
        });
        if (stop) {
          setError(stop.firewall ? FIREWALL_HOLD : stop.message);
          break;
        }
      }
    } catch {
      setError(DROPPED);
    }
    setRunning(false);
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) {
      if (r.blocked) c.blocked = (c.blocked ?? 0) + 1;
      if (!r.res) continue;
      const o = chosen(r);
      const k = needsPick(r) ? "pick" : o ? o.visible_status : "none";
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [rows]);

  const found = rows.filter((r) => chosen(r) && !needsPick(r)).length;
  const checked = rows.filter((r) => r.res).length;
  // Rows the firewall set aside are dealt with, though not checked; `left` is what a further try would send.
  const blocked = counts.blocked ?? 0;
  const done = checked + blocked;
  const left = rows.length - done;
  const rank = (r: Row) => {
    const o = needsPick(r) ? null : chosen(r);
    return o ? URGENCY[o.visible_status] ?? 6 : r.res ? 7 : 8;
  };
  // A district list can run to 3,000 groups. The page draws the first 300 and offers the rest, so it stays quick; the
  // counts, the letters and the CSV are worked out from every row whatever is drawn.
  const pageSize = seed ? 300 : 500;
  const kept = rows.filter((r) => r.keep);
  const shown = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (seed ? rank(a.r) - rank(b.r) || a.i - b.i : a.i - b.i))
    .filter(({ r }) => {
      if (!r.res) return filter === "all" || (filter === "blocked" && !!r.blocked);
      if (filter === "all") return true;
      if (filter === "pick") return needsPick(r);
      const o = chosen(r);
      if (filter === "none") return !o && !needsPick(r);
      return !needsPick(r) && o?.visible_status === filter;
    });
  // Letters go only to confirmed groups: a row that still needs a pick has no letter until someone picks.
  const letters = kept.filter((r) => !needsPick(r)).map(chosen).filter((o): o is ApiOrg => !!o && (o.visible_status === "one_year_missing" || o.visible_status === "two_years_missing"));

  function pick(i: number, ein: string | null) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, picked: ein, none: ein === null, open: false } : r)));
    focusSoon(`change-${i}`);
  }

  function reopen(i: number) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, picked: null, none: false, open: true } : r)));
    focusSoon(`pick-${i}`);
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
      // A row that was never looked up says so, rather than reading as a group that is not in the files.
      const status = o?.status_label ?? (!r.res ? "Not checked" : needsPick(r) ? "Pick the right group" : "Not found");
      return [...r.input, o?.ein ?? "", o?.name ?? "", o?.city ?? "", status, o?.filing.file_by ?? "", r.none ? "none" : r.picked ? "picked" : r.res?.confidence ?? "", o?.links.page ?? ""];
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
        // The label wraps the menu, so its text would read with every option; the name is the label alone.
        aria-label={label}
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
            <label htmlFor="paste" className="console-label first">Or paste one group per line: a name, a name and its city, or an EIN<InfoButton id="byod.paste" /></label>
            <button type="button" className="btn btn-secondary mt-4" disabled={!paste.trim()} onClick={() => {
              try {
                const text = paste;
                load(parsePasted(text), "Pasted list", (firstRow) => parsePasted(text, firstRow));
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
          {/* A heading row is named, with one click to read it as a group instead; a list read with no heading row has the same click the other way. */}
          {reader && (sheet.headerRow || sheet.rows.length > 1) ? (
            <p className="measure mt-2">
              {sheet.headerRow ? "First row used as headings." : "Every row read as a group."}{" "}
              <button type="button" className="link-btn" disabled={running} onClick={() => void readFirstRowAs(sheet.headerRow ? "group" : "headings")}>
                {sheet.headerRow ? "Treat the first row as a group" : "Use the first row as headings"}
              </button>
            </p>
          ) : null}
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
            {running ? "Checking" : `Check the list (${sheet.rows.length.toLocaleString()} ${sheet.rows.length === 1 ? "row" : "rows"})`}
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
              ? `Checked ${done.toLocaleString()} of ${rows.length.toLocaleString()}`
              : `${found.toLocaleString()} of ${rows.length.toLocaleString()} groups found${left ? `, ${left.toLocaleString()} not checked yet` : ""}${blocked ? `, ${blocked.toLocaleString()} set aside by the site's firewall` : ""}`}
            <InfoButton id="byod.counts" />
          </p>
          {error && (
            <div className="list-error" role="alert">
              <p>{error}</p>
              {!running && left > 0 && (
                <button type="button" className="btn btn-secondary mt-4" onClick={() => check(sheet, map, true)}>
                  Check the {left.toLocaleString()} {left === 1 ? "row" : "rows"} left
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
                {f.label} <span className="tnum">{f.id === "all" ? done : counts[f.id]}</span>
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
                {(showAll ? shown : shown.slice(0, pageSize)).map(({ r, i }) => {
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
                        {r.blocked ? (
                          seed ? (
                            <span>{seed.rows[i]?.name}, EIN {seed.rows[i]?.ein}. Not checked: the site&apos;s firewall set this row aside. The group search finds it by that EIN.</span>
                          ) : (
                            <span>Not checked. The site&apos;s firewall set this row aside; take out symbols such as &lt; and &gt; and check it again.</span>
                          )
                        ) : !r.res ? <span className="muted">{running ? "Checking" : "Not checked yet"}</span> : needsPick(r) ? (
                          <div className="pick" role="group" aria-label={`Pick the right group for ${yours}`}>
                            <span className="font-medium">Pick the right group<InfoButton id="byod.pick" /></span>
                            {offered(r).map((c, n) => (
                              <button key={c.ein} type="button" id={n ? undefined : `pick-${i}`} className="pick-one" onClick={() => pick(i, c.ein)}>
                                <strong>{c.name}</strong> <span className="t-small">{[c.city, c.state].filter(Boolean).join(", ")}, EIN {c.ein}</span>
                              </button>
                            ))}
                            <button type="button" className="link-btn" onClick={() => pick(i, null)}>None of these</button>
                          </div>
                        ) : o ? (
                          <>
                            <a href={o.links.page} target="_blank" rel="noopener">{o.name}</a>
                            <br />
                            <span className="t-small">{o.city}, EIN {o.ein}{seed?.rows[i]?.kind ? `, ${seed.rows[i].kind}` : ""}</span>
                            {/* A group found by its EIN is that group; one found by its name can be changed. */}
                            {r.res.confidence === "exact" ? null : (
                              <> <button type="button" id={`change-${i}`} className="link-btn t-small" aria-label={`Change the group picked for ${yours}`} onClick={() => reopen(i)}>Change</button></>
                            )}
                          </>
                        ) : r.none ? (
                          <span>
                            None of the groups offered. Try the EIN, or the school&apos;s name on its own.{" "}
                            <button type="button" id={`change-${i}`} className="link-btn t-small" aria-label={`Change the answer for ${yours}`} onClick={() => reopen(i)}>Change</button>
                          </span>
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
          {shown.length > pageSize && !showAll ? (
            <div className="mt-4">
              <p className="t-small">
                {seed
                  ? `Showing the first ${pageSize} of ${shown.length.toLocaleString()} groups, most urgent first. The counts, the letters and the CSV cover the whole list.`
                  : `Showing the first ${pageSize} rows here. The counts and the CSV cover all ${shown.length.toLocaleString()}.`}
              </p>
              <button type="button" className="btn btn-secondary mt-4" onClick={() => setShowAll(true)}>
                Show all {shown.length.toLocaleString()} {seed ? "groups" : "rows"}
              </button>
            </div>
          ) : null}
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
