// Runs "Could this be wrong?" on the 200-group eval set and writes content/debate-eval.json.
// Usage: npx tsx scripts/debate-eval.ts [pipeline/eval/eval-set-2025-11.jsonl]
// Resumable: finished groups are kept in pipeline/eval/debate-eval-runs.jsonl and skipped on a rerun.
// Re-score saved runs with today's code checks, with no model call:
//   npx tsx scripts/debate-eval.ts --rescore pipeline/eval/debate-eval-runs-v5.jsonl content/debate-eval-v5-rescored.json
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { recheck, runDebate, type DebateResult } from "../lib/ai/debate";
import { factSheet, ruleVerdict } from "../lib/facts";

type Row = { ein: number; outcome: "filed" | "revoked" | "other"; org: Parameters<typeof factSheet>[0] & { status: string } };
type Run = { ein: number; outcome: Row["outcome"]; rule: "file_now" | "check_first"; d: DebateResult | null; error?: string };

const RESCORE = process.argv[2] === "--rescore";
const SET = RESCORE ? "pipeline/eval/eval-set-2025-11.jsonl" : (process.argv[2] ?? "pipeline/eval/eval-set-2025-11.jsonl");
const RUNS = RESCORE ? process.argv[3] : "pipeline/eval/debate-eval-runs.jsonl";
const OUT = RESCORE ? process.argv[4] : "content/debate-eval.json";
// The test plays the day of the snapshot, so the timing check judges each run against that day, not today.
const SNAPSHOT_DAY = new Date("2025-11-16T17:00:00Z");

const rows: Row[] = readFileSync(SET, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const done = new Map<number, Run>();
if (existsSync(RUNS)) for (const l of readFileSync(RUNS, "utf8").trim().split("\n").filter(Boolean)) {
  const r: Run = JSON.parse(l);
  if (r.d) done.set(r.ein, r);
}

async function one(row: Row): Promise<Run> {
  const facts = factSheet(row.org, { evalTest: true });
  const rule = ruleVerdict(facts).verdict;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return { ein: row.ein, outcome: row.outcome, rule, d: await runDebate(facts, row.org.status, SNAPSHOT_DAY) };
    } catch (e) {
      if (attempt === 2) return { ein: row.ein, outcome: row.outcome, rule, d: null, error: e instanceof Error ? e.message : String(e) };
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error("unreachable");
}

async function main() {
  const todo = RESCORE ? [] : rows.filter((r) => !done.has(r.ein));
  console.log(`eval set ${rows.length}, already run ${done.size}, to run ${todo.length}`);
  let i = 0;
  const workers = Array.from({ length: 4 }, async () => {
    while (i < todo.length) {
      const row = todo[i++];
      const r = await one(row);
      appendFileSync(RUNS, JSON.stringify(r) + "\n");
      if (r.d) done.set(r.ein, r);
      else console.log(`failed ${row.ein}: ${r.error}`);
      if (done.size % 20 === 0) console.log(`  ${done.size} done`);
    }
  });
  await Promise.all(workers);

  // Every run goes through today's code checks again, so the counts always reflect the checks as they stand.
  const runs = rows.map((r) => done.get(r.ein)).filter((r): r is Run => !!r && !!r.d).map((r) => ({ ...r, d: recheck(r.d!, SNAPSHOT_DAY) }));
  const rate = (xs: Run[]) => ({ n: xs.length, filed: xs.filter((x) => x.outcome === "filed").length, revoked: xs.filter((x) => x.outcome === "revoked").length });
  const by = (k: (x: Run) => string) => {
    const g: Record<string, ReturnType<typeof rate>> = {};
    for (const v of ["file_now", "check_first"]) g[v] = rate(runs.filter((x) => k(x) === v));
    return g;
  };
  const claims = runs.flatMap((r) => r.d!.claims);
  const struck = claims.filter((c) => c.struck);
  const reasons: Record<string, number> = {};
  for (const c of struck) {
    const k = c.struck!.replace(/ \(.*\)$/, "").replace(/^Asks to file the tax year \d{4} form now.*$/, "Asks to file a form before its tax year has ended");
    reasons[k] = (reasons[k] ?? 0) + 1;
  }
  // The referee's own summary goes through code checks too; a failed one is replaced by a code-written summary.
  const faults: Record<string, number> = {};
  for (const r of runs) {
    const f = r.d!.referee.summary_fault;
    if (f) {
      const k = f.replace(/ \(.*\)$/, "").replace(/^Names \d{4} as a (missing|filing) year.*$/, "Names a year the record does not").replace(/^Asks to file the tax year \d{4} form now.*$/, "Asks to file a form before its tax year has ended");
      faults[k] = (faults[k] ?? 0) + 1;
    }
  }
  const cost = runs.reduce((s, r) => s + r.d!.cost_usd, 0);
  const ms = runs.map((r) => r.d!.ms).sort((a, b) => a - b);
  const summary = {
    ran_on: new Date().toISOString().slice(0, 10),
    ...(RESCORE ? { rescored_from: RUNS, note_rescore: "Saved runs, scored again with the code checks as they stand today. No model was called." } : {}),
    prompt_version: runs[0]?.d?.prompt_version,
    models: runs[0]?.d?.models,
    snapshot: "2025-11-16",
    window_end: "2026-10-15",
    note: "Georgia groups with two missing years on the November 16, 2025 IRS master file, a random sample of 200. Outcomes from the December 2026 IRS files. Fact-sheet rates come from the November 2024 test only.",
    groups: runs.length,
    outcomes: rate(runs),
    claims: claims.length,
    claims_struck: struck.length,
    struck_reasons: reasons,
    summaries: runs.length,
    summaries_replaced: Object.values(faults).reduce((a, b) => a + b, 0),
    summary_faults: faults,
    referee_raw: by((x) => x.d!.referee.raw_verdict),
    final: by((x) => x.d!.verdict),
    rule_only: by((x) => x.rule),
    guard_overrides: runs.filter((x) => x.d!.guard_reason).length,
    final_matches_rule: runs.filter((x) => x.d!.verdict === x.rule).length,
    cost_usd: Number(cost.toFixed(4)),
    median_ms: ms[Math.floor(ms.length / 2)] ?? 0,
    failed: rows.length - runs.length,
  };
  writeFileSync(OUT, JSON.stringify(summary, null, 2) + "\n");
  console.log(JSON.stringify(summary, null, 2));
}

main();
