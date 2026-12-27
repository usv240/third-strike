// Measures name matching on a test set nobody labelled by hand: the "other names" small groups give on the IRS
// e-Postcard file (see lib/other-names.ts). No model is called and nothing is written to the database: the script
// makes one temporary table per connection and reads.
//
//   npx tsx scripts/other-names-eval.ts --file pipeline/data/irs-2026-12-17/data-download-epostcard.txt \
//     --psql "docker exec -i <container> psql -U amplify_admin -d amplify" [--sample 1000] [--workers 6] \
//     [--thresholds 0.3,0.45] [--typos 400] [--out pipeline/eval/other-names-baseline.json] \
//     [--candidates pipeline/eval/other-names-candidates.jsonl]
//
// --psql is any command that reads SQL on standard input against a database holding public.org and
// public.cancelled_group. --candidates saves the ten closest names for each pair the rules did not settle, which is
// the input for scripts/other-names-model-eval.ts (the paid model run; this script never calls a model).
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { noApostrophe, normName, wordQuery } from "../lib/match-confidence";
import { everyKth, otherNamePairs, scoreRun, share, withTypo, type Answer, type Ranked } from "../lib/other-names";

const arg = (k: string, d = "") => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const FILE = arg("file");
const PSQL = arg("psql");
const SAMPLE = Number(arg("sample", "0"));
const WORKERS = Number(arg("workers", "6"));
// A threshold is a number, or two joined by ">" ("0.5>0.3"): search at the first, and only when that finds nothing
// search again at the second. That is the two-pass close-spelling search in lib/match.ts and lib/org.ts.
type Threshold = { label: string; first: number; then: number | null };
const THRESHOLDS: Threshold[] = arg("thresholds", "0.3").split(",").map((label) => { const [a, b] = label.split(">").map(Number); return { label, first: a, then: b ?? null }; });
const TYPOS = Number(arg("typos", "400"));
const OUT = arg("out");
const CANDIDATES = arg("candidates");
if (!FILE || !PSQL) {
  console.error("usage: npx tsx scripts/other-names-eval.ts --file <e-Postcard file> --psql \"<command that runs psql>\" [--sample N]");
  process.exit(2);
}

// Both tables as one relation, with the columns the site's own name query reads (lib/match.ts).
const GROUPS = `(select ein, name, sort_name, display_name, city, state::text as state, missing, search, fold from public.org
  union all select ein, name, null::text, display_name, city, state::text, 3::smallint, search, fold from public.cancelled_group)`;

type Row = { ein: number; other: string; city: string; state: string };
type Input = Row & { i: number; t: string; typed: string; ws: string | null };

const csv = (v: string | number | null) => (v === null || v === "" ? "" : `"${String(v).replace(/"/g, '""')}"`);

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (quoted) {
      if (c === '"' && text[k + 1] === '"') { cell += '"'; k++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function psql(sql: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(`${PSQL} -q --csv -t -v ON_ERROR_STOP=1`, { shell: true, stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(err.slice(0, 600) || `psql ended with ${code}`))));
    child.stdin.end(sql);
  });
}

// Set in main(): edit distance is measured only where the fuzzystrmatch extension is installed.
let HAS_EDIT_DISTANCE = false;

/** place: whether the list gave the city and state too, as a treasurer's list often does. */
type Mode = { where: "words" | "words_or_spelling" | "spelling"; threshold: number; hideTruth: boolean; limit: number; place: boolean };

/** One pass over some inputs: the site's name query, once per input, through a lateral join. */
async function pass(inputs: Input[], mode: Mode): Promise<Map<number, Ranked[]>> {
  const out = new Map<number, Ranked[]>();
  const slices = Array.from({ length: Math.min(WORKERS, Math.max(1, inputs.length)) }, (_, w) => inputs.filter((_, k) => k % WORKERS === w)).filter((s) => s.length);
  const cond = {
    words: `i.ws is not null and o.search @@ to_tsquery('simple', i.ws)`,
    words_or_spelling: `(i.ws is not null and o.search @@ to_tsquery('simple', i.ws)) or o.fold operator(extensions.%) public.ts_unaccent(i.t)`,
    spelling: `o.fold operator(extensions.%) public.ts_unaccent(i.t)`,
  }[mode.where];
  await Promise.all(slices.map(async (slice) => {
    const sql = `set pg_trgm.similarity_threshold = ${mode.threshold};
create temp table inp (i int, ein int, t text, typed text, ws text, city text, st text);
copy inp from stdin with (format csv);
${slice.map((r) => [r.i, r.ein, r.t, r.typed, r.ws, mode.place ? r.city : null, mode.place ? r.state : null].map((v) => csv(v)).join(",")).join("\n")}
\\.
select i.i, x.ein, x.display_name, x.name, x.sort_name, x.city, x.sim, x.bonus, x.lev
  from inp i, lateral (
    select y.* from (
      select o.ein, o.display_name, o.name, o.sort_name, o.city,
             greatest(extensions.similarity(o.fold, public.ts_unaccent(i.t)), extensions.similarity(o.fold, public.ts_unaccent(i.typed))) as sim,
             case when i.city is not null and lower(o.city) = lower(i.city) then 0.25 else 0 end as bonus,
             ${HAS_EDIT_DISTANCE ? "extensions.levenshtein(left(o.fold, 250), left(public.ts_unaccent(i.t), 250))" : "0"} as lev,
             o.missing
        from ${GROUPS} o
       where (${cond}) and (i.st is null or o.state = i.st) ${mode.hideTruth ? "and o.ein <> i.ein" : ""}) y
     order by y.sim + y.bonus desc, y.missing desc
     limit ${mode.limit}) x;`;
    for (const c of parseCsv(await psql(sql))) {
      if (c.length < 9) continue;
      const bonus = Number(c[7]);
      const hit: Ranked & { lev: number } = { ein: Number(c[1]), display_name: c[2], name: c[3], sort_name: c[4] || null, city: c[5] || null, score: Number(c[6]) + bonus, cityBonus: bonus, lev: Number(c[8]) };
      const key = Number(c[0]);
      const list = out.get(key) ?? [];
      list.push(hit);
      out.set(key, list);
    }
  }));
  return out;
}

const NEAR_EXACT = 0.8; // lib/match.ts: a word match this close stands without the slower spelling search.
const asAnswer = (r: Input, hits: Ranked[], place: boolean): Answer => ({ truth: r.ein, typed: r.other, city: place ? r.city : null, hits: hits.slice(0, 4) });

/** The site's two steps (lib/match.ts byNameOnce): every word first, then words or a close spelling. */
async function siteSteps(inputs: Input[], th: Threshold, hideTruth: boolean, place: boolean): Promise<{ answers: Answer[]; spellingRuns: number; secondRuns: number; top10: Map<number, Ranked[]> }> {
  const threshold = th.first;
  const fast = await pass(inputs, { where: "words", threshold, hideTruth, limit: 4, place });
  const stands = (r: Input) => { const top = fast.get(r.i)?.[0]; return !!top && top.score - top.cityBonus >= NEAR_EXACT && (!place || !r.city || top.cityBonus > 0); };
  const slow = inputs.filter((r) => !stands(r));
  const second = await pass(slow, { where: "words_or_spelling", threshold, hideTruth, limit: 10, place });
  let again: Input[] = [];
  if (th.then !== null) {
    again = slow.filter((r) => !second.get(r.i)?.length);
    for (const [k, v] of await pass(again, { where: "words_or_spelling", threshold: th.then, hideTruth, limit: 10, place })) second.set(k, v);
  }
  return { answers: inputs.map((r) => asAnswer(r, second.get(r.i) ?? fast.get(r.i) ?? [], place)), spellingRuns: slow.length, secondRuns: again.length, top10: second };
}

const toInputs = (rows: Row[]): Input[] =>
  rows.map((p, i) => { const t = normName(p.other); return { ...p, i, t, typed: noApostrophe(p.other).trim().toLowerCase(), ws: wordQuery(t) }; });

async function main() {
  const lines = readFileSync(FILE, "utf8").split("\n");
  const all = otherNamePairs(lines);
  console.log(`${lines.length.toLocaleString("en-US")} lines read, ${all.length.toLocaleString("en-US")} school-like other-name pairs`);
  const present = new Set((await psql(`select ein from ${GROUPS} o where ein = any(array[${[...new Set(all.map((p) => p.ein))].join(",")}]::int[]);`)).split("\n").map((l) => Number(l.trim())).filter(Boolean));
  const inDb = all.filter((p) => present.has(p.ein));
  console.log(`${inDb.length.toLocaleString("en-US")} of them name a group this database holds`);
  HAS_EDIT_DISTANCE = (await psql("select count(*) from pg_extension where extname = 'fuzzystrmatch';")).trim() === "1";
  const inputs = toInputs(everyKth(inDb, SAMPLE));
  console.log(`testing ${inputs.length.toLocaleString("en-US")} pairs with ${WORKERS} connections`);

  const runs: unknown[] = [];
  const report = {
    ran_on: new Date().toISOString().slice(0, 10),
    file: FILE.replace(/\\/g, "/").split("/").slice(-2).join("/"),
    pairs_in_file: all.length,
    pairs_in_database: inDb.length,
    pairs_tested: inputs.length,
    what: "Type a group's other name from the e-Postcard file; the EIN on the same line is the right answer.",
    runs,
  };
  const line = (label: string, s: ReturnType<typeof scoreRun>, extra = "") =>
    console.log(`${label.padEnd(46)} first ${share(s.firstRight, s.pairs)}%  shown ${share(s.shownRight, s.pairs)}%  called a match ${share(s.answered, s.pairs)}% (wrong ${share(s.answeredWrong, s.pairs)}% of all)  high ${s.high}, wrong ${s.highWrong}${extra}`);
  const secs = (t: number) => Math.round((Date.now() - t) / 1000);

  // 1. Plain baseline: closest names by trigram similarity alone, name only.
  let t0 = Date.now();
  const plain = await pass(inputs, { where: "spelling", threshold: 0.3, hideTruth: false, limit: 10, place: false });
  const plainScore = scoreRun(inputs.map((r) => asAnswer(r, plain.get(r.i) ?? [], false)));
  line("trigram similarity alone (0.3), name only", plainScore, `  ${secs(t0)} s`);
  runs.push({ method: "trigram similarity alone", given: "name", threshold: 0.3, seconds: secs(t0), ...plainScore });

  // 2. The same ten candidates, put in order by edit distance (fuzzystrmatch levenshtein) instead.
  if (HAS_EDIT_DISTANCE) {
    const editScore = scoreRun(inputs.map((r) => asAnswer(r, [...((plain.get(r.i) ?? []) as (Ranked & { lev: number })[])].sort((a, b) => a.lev - b.lev), false)));
    line("trigram top ten, ordered by edit distance", editScore);
    runs.push({ method: "trigram top ten ordered by edit distance (fuzzystrmatch levenshtein)", given: "name", threshold: 0.3, ...editScore });
  } else console.log("edit distance not measured: this database does not have the fuzzystrmatch extension");

  // 3. The site's own two steps, at each close-spelling threshold asked for, with and without the city and state.
  let unsettled: { input: Input; hits: Ranked[] }[] = [];
  for (const place of [false, true]) {
    for (const threshold of THRESHOLDS) {
      t0 = Date.now();
      const { answers, spellingRuns, secondRuns, top10 } = await siteSteps(inputs, threshold, false, place);
      const s = scoreRun(answers);
      const took = secs(t0);
      const given = place ? "name, city and state" : "name";
      line(`site steps at ${threshold.label}, ${given}`, s, `  ${took} s, ${spellingRuns} spelling searches, ${secondRuns} second passes`);
      // Decoys: the same names with the right group hidden, so any match the rules call is a wrong one.
      const d = scoreRun((await siteSteps(inputs, threshold, true, place)).answers);
      console.log(`${"  with the right group hidden".padEnd(46)} called a match ${share(d.answered, d.pairs)}%  high ${d.high}  held back ${share(d.pairs - d.answered, d.pairs)}%`);
      runs.push({ method: "site steps: every word, then words or close spelling, then the confidence rules", given, threshold: threshold.label, seconds: took, spelling_searches: spellingRuns, second_passes: secondRuns, ...s, right_group_hidden: { called_a_match: d.answered, high: d.high, held_back: d.pairs - d.answered } });
      if (place && threshold === THRESHOLDS[0]) {
        unsettled = inputs.map((input, k) => ({ input, hits: top10.get(input.i) ?? [], high: scoreRun([answers[k]]).high })).filter((x) => !x.high);
      }
    }
  }

  // 4. Misspellings: a group's shown name with two letters of its longest word swapped. This is the case the
  //    close-spelling search exists for, so it shows what a higher threshold would lose. Only names that one group
  //    alone holds are used, so there is one right answer.
  const named = parseCsv(await psql("select ein, display_name, city, state from public.org where display_name ~* 'PTA|PTO|PTSA|booster' order by ein;")).filter((c) => c.length >= 4);
  const holders = new Map<string, number>();
  for (const c of named) holders.set(normName(c[1]), (holders.get(normName(c[1])) ?? 0) + 1);
  const single = named.filter((c) => holders.get(normName(c[1])) === 1);
  const typoRows: Row[] = everyKth(single, Math.min(single.length, TYPOS * 2)).map((c) => ({ ein: Number(c[0]), other: withTypo(c[1]), city: c[2], state: c[3] })).filter((p) => p.other).slice(0, TYPOS);
  console.log(`misspelling set: ${typoRows.length} of ${single.length.toLocaleString("en-US")} parent group and booster names that one group alone holds`);
  if (typoRows.length) {
    const typos = toInputs(typoRows);
    for (const threshold of THRESHOLDS) {
      t0 = Date.now();
      const { answers, spellingRuns, secondRuns } = await siteSteps(typos, threshold, false, false);
      const s = scoreRun(answers);
      line(`misspelled shown name at ${threshold.label}, name only`, s, `  ${secs(t0)} s, ${spellingRuns} spelling searches, ${secondRuns} second passes`);
      runs.push({ method: "shown name with two letters swapped in its longest word", names_tested: typos.length, given: "name", threshold: threshold.label, seconds: secs(t0), spelling_searches: spellingRuns, second_passes: secondRuns, ...s });
    }
  }

  if (OUT) { writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n"); console.log(`wrote ${OUT}`); }
  if (CANDIDATES) {
    writeFileSync(CANDIDATES, unsettled.map(({ input, hits }) => JSON.stringify({ ein: input.ein, typed: input.other, city: input.city, state: input.state, candidates: hits.map((h) => ({ ein: h.ein, name: h.display_name, legal: h.name, city: h.city, sim: Math.round((h.score - h.cityBonus) * 100) / 100 })) })).join("\n") + "\n");
    console.log(`wrote ${CANDIDATES}: ${unsettled.length} pairs the rules did not call "high", each with up to ten candidates`);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
