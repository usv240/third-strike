// Runs "Could this be wrong?" on the 200-group eval set and writes content/debate-eval.json.
// Usage: npx tsx scripts/debate-eval.ts [pipeline/eval/eval-set-2025-11.jsonl]
// Resumable: finished groups are kept in pipeline/eval/debate-eval-runs.jsonl and skipped on a rerun.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { checkSummary, runDebate, type DebateResult } from "../lib/ai/debate";
import { factSheet, ruleVerdict } from "../lib/facts";

type Row = { ein: number; outcome: "filed" | "revoked" | "other"; org: Parameters<typeof factSheet>[0] & { status: string } };
type Run = { ein: number; outcome: Row["outcome"]; rule: "file_now" | "check_first"; d: DebateResult | null; error?: string };

const SET = process.argv[2] ?? "pipeline/eval/eval-set-2025-11.jsonl";
const RUNS = "pipeline/eval/debate-eval-runs.jsonl";
const OUT = "content/debate-eval.json";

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
      return { ein: row.ein, outcome: row.outcome, rule, d: await runDebate(facts, row.org.status) };
    } catch (e) {
      if (attempt === 2) return { ein: row.ein, outcome: row.outcome, rule, d: null, error: e instanceof Error ? e.message : String(e) };
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error("unreachable");
}

async function main() {
  const todo = rows.filter((r) => !done.has(r.ein));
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

  const runs = rows.map((r) => done.get(r.ein)).filter((r): r is Run => !!r && !!r.d);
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
    const k = c.struck!.replace(/ \(.*\)$/, "");
    reasons[k] = (reasons[k] ?? 0) + 1;
  }
  // The referee's own summary goes through code checks too; a failed one is replaced by a code-written summary.
  const faults: Record<string, number> = {};
  for (const r of runs) {
    // Checked again here on the referee's own words, so the count always reflects the checks as they stand.
    const f = checkSummary(r.d!.referee.summary_said ?? r.d!.referee.summary, r.d!.facts);
    if (f) {
      const k = f.replace(/ \(.*\)$/, "").replace(/^Names \d{4} as a (missing|filing) year.*$/, "Names a year the record does not");
      faults[k] = (faults[k] ?? 0) + 1;
    }
  }
  const cost = runs.reduce((s, r) => s + r.d!.cost_usd, 0);
  const ms = runs.map((r) => r.d!.ms).sort((a, b) => a - b);
  const summary = {
    ran_on: new Date().toISOString().slice(0, 10),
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
