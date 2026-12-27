// Writes lib/backtest-set.json: the 200 Georgia groups of the November 16, 2025 test, cut down to what the date rule
// reads and what the IRS did afterwards. The site carries this file so any build can run its own rule over the same
// groups (GET /api/app/backtest), which is what the promotion gate asks a new build before it serves visitors.
//   node scripts/backtest-set.mjs            writes the file
//   node scripts/backtest-set.mjs --check    exits 1 if the file on disk differs from what would be written
// The source, pipeline/eval/eval-set-2025-11.jsonl, is built from IRS files by pipeline/eval/build_eval_set.py.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(root, "pipeline", "eval", "eval-set-2025-11.jsonl");
const OUT = join(root, "lib", "backtest-set.json");

/** The month a tax year ends, read back from a due date: the form is due on the 15th of the 5th month after it. */
export const periodEndMonth = (dueDate) => {
  const m = Number(dueDate.slice(5, 7));
  return m > 5 ? m - 5 : m + 7;
};

export function buildSet(jsonl) {
  const rows = jsonl.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
  return {
    as_of: rows[0].org.as_of,
    // The test counts a group only when its third due date fell by this day.
    window_end: "2026-10-15",
    source: "pipeline/eval/eval-set-2025-11.jsonl",
    // p: last tax period on file (YYYYMM) or null for a group that never filed; r: month the IRS approved it (YYYYMM);
    // m: month its tax year ends; c: the cancel date the pipeline worked out that day; o: what the IRS files showed later.
    groups: rows.map(({ org, outcome }) => ({ p: org.latest_period, r: org.ruling_ym, m: periodEndMonth(org.cancel_on), c: org.cancel_on, o: outcome })),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = `${JSON.stringify(buildSet(readFileSync(SOURCE, "utf8")))}\n`;
  if (process.argv.includes("--check")) {
    let now = "";
    try { now = readFileSync(OUT, "utf8").replace(/\r\n/g, "\n"); } catch { /* missing reads as different */ }
    if (now !== text) { console.error("lib/backtest-set.json is out of date. Run: node scripts/backtest-set.mjs"); process.exit(1); }
    console.log("lib/backtest-set.json matches pipeline/eval/eval-set-2025-11.jsonl.");
  } else {
    writeFileSync(OUT, text);
    console.log(`Wrote lib/backtest-set.json (${JSON.parse(text).groups.length} groups).`);
  }
}
