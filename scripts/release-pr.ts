// A monthly IRS file as a git branch and a pull request with its own backend. PREPARED, NOT YET USED: no release has
// gone through it, and the commands that reach GitHub or Amplify have never been run from here.
//
// Nothing below changes anything unless --apply is given. Without it, every verb prints the commands it would run;
// "report", "check" and "promote" also make read-only requests (two public summaries, and `gh pr view`).
//
//   npx tsx scripts/release-pr.ts plan    --as-of 2026-12-17 --parts <folder of .sql parts>
//       every step of one release, in order. Reads the parts to hash them; runs no command.
//   npx tsx scripts/release-pr.ts open    --as-of <date> --parts <folder> [--watch watch.json] --apply
//       branch data/irs-<date>, the manifest (pipeline/releases/irs-<date>.json), commit, push, pull request.
//   npx tsx scripts/release-pr.ts load    --as-of <date> --parts <folder> --branch-arn <arn> --apply
//       loads each part into the branch's own backend, after its SHA-256 matches the manifest.
//   npx tsx scripts/release-pr.ts report  --as-of <date> --branch-url <the branch's address> [--pr <number> --apply]
//       reads the branch's summary, the live summary and the branch build's back-test, and prints the comment.
//       With --apply it also keeps the reviewed summary on the branch and posts the comment. Exit code 1 when a
//       check holds the release.
//   npx tsx scripts/release-pr.ts promote --as-of <date> --parts <folder> --pr <number> --apply
//       only when the pull request is merged, the review held nothing and the files are the reviewed bytes: loads
//       the same parts into production, then compares the live row checksum with the reviewed one.
//   npx tsx scripts/release-pr.ts check   --as-of <date>
//       read only: does the live site now hold the reviewed load?
//   npx tsx scripts/release-pr.ts close   --as-of <date> --branch-arn <arn>
//       prints the two clean-up commands. Deleting is left to a person.
//
// Not checked, so read before a first real run (docs/MONTHLY-FILE-AS-PULL-REQUEST.md):
//   - that this app is linked to its GitHub repository in Amplify, so a pull request gets a deployment and a backend;
//   - the exact flags of `aws amplifygen3 branch list` and `branch delete` (both are printed, never run);
//   - that a full national load fits one more backend on the plan (10 backend branches, 1 GB each).
// The live summary is cached for up to an hour, so `promote` may read the old one right after the load; `check`
// reads it again.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ReleaseSummary } from "../lib/release-diff";
import {
  branchName, checkParts, isDay, manifestOf, manifestPath, mayLoadProduction, partOrder, plan, prComment, review, reviewedPath, RELEASES_DIR, sameLoad, stepLine,
  type BacktestAnswer, type Manifest, type Part, type Phase, type PrState, type Reviewed, type Step,
} from "./release-pr-lib";

const VERBS = ["plan", "open", "load", "report", "promote", "check", "close"] as const;
type Verb = (typeof VERBS)[number];
const arg = (k: string, d = "") => { const i = process.argv.indexOf(`--${k}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : d; };
const has = (k: string) => process.argv.includes(`--${k}`);
const LIVE = (process.env.LIVE_SITE ?? "https://third-strike.amplify.app").replace(/\/+$/, "");
const UA = "third-strike-release-pr/1.0";

class Stop extends Error {
  constructor(message: string, readonly code = 2) { super(message); }
}

function partsOnDisk(dir: string): Part[] {
  if (!dir || !existsSync(dir)) throw new Stop(`--parts ${dir || "<folder>"}: no such folder`);
  return partOrder(readdirSync(dir)).map((file) => {
    const bytes = readFileSync(join(dir, file));
    return { file, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  });
}
const readJson = <T,>(path: string): T | null => (existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : null);
const writeJson = (path: string, value: unknown) => { mkdirSync(RELEASES_DIR, { recursive: true }); writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`); };
function bodyFile(text: string): string {
  const path = join(mkdtempSync(join(tmpdir(), "release-pr-")), "body.md");
  writeFileSync(path, text);
  return path;
}

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Stop(`${url} answered ${r.status}`);
  return (await r.json()) as T;
}

/** Runs one command, or prints it when --apply is absent. Stops the release on the first command that does not succeed. */
function run(cmd: string[], apply: boolean, capture = false): string {
  const shown = cmd.map((a) => (/[\s"]/.test(a) ? `"${a}"` : a)).join(" ");
  if (!apply) { console.log(`would run: ${shown}`); return ""; }
  console.log(`> ${shown}`);
  const r = spawnSync(cmd[0], cmd.slice(1), { encoding: "utf8", stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit", maxBuffer: 16 * 1024 * 1024 });
  if (r.error) throw new Stop(`${cmd[0]}: ${r.error.message}`);
  if (r.status !== 0) throw new Stop(`${cmd[0]} ended with code ${r.status}. Nothing after it was run.`, 1);
  return capture ? (r.stdout ?? "") : "";
}

async function main() {
  const verb = process.argv[2] as Verb;
  const asOf = arg("as-of");
  if (!VERBS.includes(verb) || !isDay(asOf)) throw new Stop(`usage: npx tsx scripts/release-pr.ts <${VERBS.join("|")}> --as-of <the IRS file date, like 2026-12-17> [options]. The top of the file lists them.`);
  const apply = has("apply");
  const partsDir = arg("parts");
  const branch = branchName(asOf);
  const stepsOf = (phase: Phase, parts: string[]): Step[] => plan({ asOf, parts, partsDir: partsDir || "<folder>", branchArn: arg("branch-arn"), pr: arg("pr"), base: arg("base", "main") }).filter((s) => s.phase === phase);
  const manifest = () => {
    const m = readJson<Manifest>(manifestPath(asOf));
    if (!m) throw new Stop(`${manifestPath(asOf)} is not here. Run "open" first, on the branch ${branch}.`);
    return m;
  };

  if (verb === "plan") {
    const onDisk = partsOnDisk(partsDir);
    const m = manifestOf({ asOf, madeOn: new Date().toISOString().slice(0, 10), parts: onDisk, watch: arg("watch") ? readJson(arg("watch")) : null });
    const steps = plan({ asOf, parts: onDisk.map((p) => p.file), partsDir, branchArn: arg("branch-arn"), pr: arg("pr"), base: arg("base", "main") });
    console.log(`One release of the IRS files of ${asOf}: ${m.parts.length} parts, ${m.parts.reduce((a, p) => a + p.bytes, 0).toLocaleString("en-US")} bytes, branch ${branch}.`);
    console.log("");
    steps.forEach((s, i) => console.log(stepLine(s, i)));
    console.log("");
    console.log("Nothing was run. Each verb runs its own steps, and only with --apply.");
    return;
  }

  if (verb === "open") {
    const onDisk = partsOnDisk(partsDir);
    const m = manifestOf({ asOf, madeOn: new Date().toISOString().slice(0, 10), parts: onDisk, watch: arg("watch") ? readJson(arg("watch")) : null });
    const body = `The IRS files of ${asOf} as one reviewed release.\n\nThis branch holds the manifest: the SHA-256 of each SQL part that will be loaded${m.inputs.length ? " and of each IRS file it was built from" : ""}. The parts are loaded into this branch's own backend, which starts empty, and the difference against the live site is posted here as a comment. Merging approves loading the same bytes into production.\n`;
    for (const s of stepsOf("open", onDisk.map((p) => p.file))) {
      if (!s.cmd) {
        if (apply) writeJson(manifestPath(asOf), m);
        console.log(`${apply ? "wrote" : "would write"} ${manifestPath(asOf)} (${m.parts.length} parts)`);
      } else run(s.cmd.map((a) => (a === "<a file the script writes>" ? (apply ? bodyFile(body) : a) : a)), apply);
    }
    return;
  }

  if (verb === "load") {
    const m = manifest();
    const reasons = checkParts(m, partsOnDisk(partsDir));
    if (reasons.length) throw new Stop(`Not loaded. ${reasons.join(". ")}.`, 1);
    if (!arg("branch-arn")) throw new Stop("--branch-arn is needed: the branch's own backend. `aws amplifygen3 branch list --env preview` names it. Without it the load would go to the shared preview backend.");
    for (const s of stepsOf("load", m.parts.map((p) => p.file))) if (s.cmd && !s.byHand) run(s.cmd, apply);
    return;
  }

  if (verb === "report") {
    const m = manifest();
    const branchUrl = arg("branch-url").replace(/\/+$/, "");
    if (!/^https:\/\//.test(branchUrl)) throw new Stop("--branch-url is needed: the https address of the branch's own deployment.");
    if (branchUrl === LIVE) throw new Stop("--branch-url is the live site. The report compares a branch with the live site.");
    const [next, live] = await Promise.all([get<ReleaseSummary>(`${branchUrl}/api/app/release-summary`), get<ReleaseSummary>(`${LIVE}/api/app/release-summary`)]);
    const backtest = await get<BacktestAnswer>(`${branchUrl}/api/app/backtest`).catch(() => null);
    const r = review({ manifest: m, next, live, backtest, branchUrl, readAt: new Date().toISOString() });
    const comment = prComment(r, m);
    console.log(comment);
    if (apply) {
      if (!arg("pr")) throw new Stop("--pr is needed to post the comment.");
      writeJson(reviewedPath(asOf), r);
      for (const s of stepsOf("report", m.parts.map((p) => p.file))) {
        if (s.cmd) run(s.cmd.map((a) => (a === "<a file the script writes>" ? bodyFile(comment) : a)), true);
      }
    } else console.log("Nothing was posted or written. Add --pr <number> --apply to keep the reviewed summary and post this comment.");
    if (r.held.length) throw new Stop(`Held: ${r.held.join("; ")}.`, 1);
    return;
  }

  if (verb === "promote") {
    const m = manifest();
    const reviewed = readJson<Reviewed>(reviewedPath(asOf));
    if (!arg("pr")) throw new Stop("--pr is needed: the pull request whose merge is the approval.");
    const steps = stepsOf("promote", m.parts.map((p) => p.file));
    // Reading the pull request changes nothing, so it runs with or without --apply.
    const seen = run(steps[0].cmd!, true, true);
    let pr: PrState | null = null;
    try { pr = JSON.parse(seen) as PrState; } catch { pr = null; }
    const may = mayLoadProduction({ pr, manifest: m, reviewed, onDisk: partsOnDisk(partsDir) });
    if (!may.ok) throw new Stop(`Production was not touched. ${may.reasons.join(". ")}.`, 1);
    for (const s of steps.slice(1)) if (s.cmd) run(s.cmd, apply);
    if (!apply) return;
    const after = await get<ReleaseSummary>(`${LIVE}/api/app/release-summary`);
    const same = sameLoad(reviewed!, after);
    console.log(same.line);
    if (!same.ok) throw new Stop(`The live summary is kept for up to an hour, so it may still be the old one. Read it again with: npx tsx scripts/release-pr.ts check --as-of ${asOf}`, 1);
    return;
  }

  if (verb === "check") {
    const reviewed = readJson<Reviewed>(reviewedPath(asOf));
    if (!reviewed) throw new Stop(`${reviewedPath(asOf)} is not here, so there is no reviewed load to compare with.`);
    const same = sameLoad(reviewed, await get<ReleaseSummary>(`${LIVE}/api/app/release-summary`));
    console.log(same.line);
    if (!same.ok) throw new Stop("", 1);
    return;
  }

  // close: printed only.
  stepsOf("close", []).forEach((s, i) => console.log(stepLine(s, i)));
  console.log("\nThese are for a person to run, after the production load is checked. The script does not delete anything.");
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/release-pr.ts")) {
  main().catch((e: unknown) => {
    const message = e instanceof Error ? e.message : String(e);
    if (message) console.error(message);
    process.exit(e instanceof Stop ? e.code : 2);
  });
}
