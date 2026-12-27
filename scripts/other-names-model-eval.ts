// Measures the AI's one job on a pasted list (lib/ai/name-reader.ts) on pairs nobody labelled by hand: the "other
// names" on the IRS e-Postcard file, where the EIN on the same line is the right answer.
//
// THIS SCRIPT CALLS A PAID MODEL ONLY WITH --run. Without it, it reads the file, prints what a run would send and
// what the plain baseline scores, and stops.
//
//   1. Make the input (no model, see scripts/other-names-eval.ts):
//        npx tsx scripts/other-names-eval.ts --file <e-Postcard file> --psql "<command that runs psql>" \
//          --candidates pipeline/eval/other-names-candidates.jsonl
//      It holds each pair the rules did not call "high", with the closest groups the database found.
//   2. See what a run would send, with no model call:
//        npx tsx scripts/other-names-model-eval.ts --candidates pipeline/eval/other-names-candidates.jsonl
//   3. The paid run (Amazon Bedrock, AWS credentials in the environment):
//        npx tsx scripts/other-names-model-eval.ts --candidates pipeline/eval/other-names-candidates.jsonl --run \
//          [--limit 400] [--out pipeline/eval/other-names-model.json]
//
// The comparison it prints: "take the first group offered" (the plain baseline) against the model's pick, on the same
// rows, with wrong picks counted apart from rows where the model named none.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MAX_CANDIDATES, MAX_ROWS, NAME_READER_VERSION, plain, readerPrompt, scoreSuggestions, suggest, SYSTEM, type Labelled, type Suggestion } from "../lib/ai/name-reader";
import { everyKth, share } from "../lib/other-names";

const arg = (k: string, d = "") => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const has = (k: string) => process.argv.includes(`--${k}`);
const FILE = arg("candidates");
const LIMIT = Number(arg("limit", "0"));
const OUT = arg("out");
const RUN = has("run");

type Line = { ein: number; typed: string; city: string | null; state: string | null; candidates: { ein: number; name: string; legal?: string | null; city: string | null }[] };

/** The rows as the site would send them: the typed name, its city and state, and the first groups the search found. */
export function labelled(lines: Line[]): Labelled<number>[] {
  return lines
    .filter((l) => l.candidates?.length && plain(l.typed).length >= 2)
    .map((l, i) => ({
      i,
      truth: l.ein,
      typed: plain(l.typed),
      city: plain(l.city) || null,
      state: plain(l.state) || null,
      candidates: l.candidates.slice(0, MAX_CANDIDATES).map((c) => ({ ein: c.ein, name: plain(c.name), legal: plain(c.legal), city: c.city, state: l.state })),
    }));
}

async function main() {
  if (!FILE || !existsSync(FILE)) {
    console.error("usage: npx tsx scripts/other-names-model-eval.ts --candidates <file from other-names-eval.ts --candidates> [--limit N] [--run] [--out file]");
    process.exit(2);
  }
  const lines: Line[] = readFileSync(FILE, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
  const rows = everyKth(labelled(lines), LIMIT);
  const batches = Array.from({ length: Math.ceil(rows.length / MAX_ROWS) }, (_, k) => rows.slice(k * MAX_ROWS, (k + 1) * MAX_ROWS));
  const chars = batches.reduce((n, b) => n + SYSTEM.length + readerPrompt(b).length, 0);
  const base = scoreSuggestions(rows, []);
  console.log(`${lines.length} pairs in the file, ${rows.length} tested, ${batches.length} model calls of up to ${MAX_ROWS} rows`);
  console.log(`right group among the ${MAX_CANDIDATES} offered: ${base.shown} of ${base.pairs} (${share(base.shown, base.pairs)}%). No pick can be right on the others.`);
  console.log(`plain baseline, take the first group offered: ${base.firstRight} of ${base.pairs} right (${share(base.firstRight, base.pairs)}%)`);
  console.log(`a run would send ${chars.toLocaleString("en-US")} characters in all (the model's own token count is printed after a run)`);
  if (!RUN) {
    console.log("No model was called. Add --run to make the paid run.");
    return;
  }

  const suggestions: Suggestion<number>[] = [];
  const usage = { calls: 0, errors: 0, input_tokens: 0, output_tokens: 0, cost_usd: 0, ms: 0, models: new Set<string>() };
  for (const [k, batch] of batches.entries()) {
    // Rows are numbered from 1 inside each call; `i` carries each row's place in the whole set.
    const r = await suggest(batch, { budgetMs: 30000 });
    usage.calls++;
    usage.ms += r.ms;
    if (r.error) { usage.errors++; console.error(`call ${k + 1}: ${r.error}`); }
    if (r.usage) {
      usage.input_tokens += r.usage.input_tokens;
      usage.output_tokens += r.usage.output_tokens;
      usage.cost_usd += r.usage.cost_usd;
      usage.models.add(r.usage.model);
    }
    suggestions.push(...r.suggestions);
    process.stdout.write(`\rcall ${k + 1} of ${batches.length}`);
  }
  process.stdout.write("\n");
  const s = scoreSuggestions(rows, suggestions);
  console.log(`model pick right: ${s.right} of ${s.pairs} (${share(s.right, s.pairs)}%); wrong: ${s.wrong} (${share(s.wrong, s.pairs)}%); named none: ${s.none}`);
  console.log(`  named none though the right group was offered: ${s.noneWhenShown}; named none when it was not offered: ${s.noneWhenAbsent}; named a group when the right one was not offered: ${s.wrongWhenAbsent}`);
  console.log(`  ${usage.calls} calls, ${usage.errors} errors, ${usage.input_tokens} tokens in, ${usage.output_tokens} out, $${usage.cost_usd.toFixed(4)}, ${Math.round(usage.ms / 1000)} s`);
  if (OUT) {
    writeFileSync(OUT, JSON.stringify({
      ran_on: new Date().toISOString().slice(0, 10),
      version: NAME_READER_VERSION,
      input: FILE.replace(/\\/g, "/").split("/").slice(-1)[0],
      what: "For each pair the rules did not settle, a model names one of the groups offered or none. The EIN on the IRS line is the right answer.",
      baseline_first_offered: { right: s.firstRight, of: s.pairs },
      model: { ...s, calls: usage.calls, errors: usage.errors, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, cost_usd: Number(usage.cost_usd.toFixed(4)), models: [...usage.models] },
    }, null, 2) + "\n");
    console.log(`wrote ${OUT}`);
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/other-names-model-eval.ts")) {
  main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
