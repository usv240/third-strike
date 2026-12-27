// A monthly IRS file as a git branch and a pull request: the parts that are plain logic, with no file, network or
// command in them, so tests/unit/release-pr.test.ts can check each one. scripts/release-pr.ts is the runner.
//
// The shape of one release:
//   1. open     a branch data/irs-<file date> holding one small file, the manifest: the SHA-256 of every SQL part
//               that will be loaded and of every IRS file it was built from. A pull request for that branch.
//   2. load     the same parts, checked against the manifest, into the branch's own backend. A branch backend starts
//               empty, so this is a full load and never a copy of production.
//   3. report   the branch's summary against the live site's: the difference, the four review checks, the row
//               checksum and the back-test, posted on the pull request and kept as a file on the branch.
//   4. promote  after the merge, and only then: the same parts, checked against the manifest again, into production.
//               "Promote" for data means loading the same bytes a second time; the row checksum shows the two loads
//               match.
//   5. close    delete the branch backend and the git branch. Printed for a person to run; never run by the script.
import { diffLine, releaseDiff, reviewGates, type ReleaseSummary } from "../lib/release-diff";

export const RELEASES_DIR = "pipeline/releases";
export const PHASES = ["open", "load", "report", "promote", "close"] as const;
export type Phase = (typeof PHASES)[number];

export type Part = { file: string; bytes: number; sha256: string };
export type Input = { key: string; sha256: string; posted_on: string | null };
export type Manifest = {
  as_of: string;
  branch: string;
  made_on: string;
  /** The SQL parts in the order they are loaded. */
  parts: Part[];
  /** The IRS files the parts were built from, when the watch report was given. */
  inputs: Input[];
  rebuild_with: string | null;
};

/** A real calendar day written as 2026-12-17. */
export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function branchName(asOf: string): string {
  if (!isDay(asOf)) throw new Error(`"${asOf}" is not a date like 2026-12-17`);
  return `data/irs-${asOf}`;
}
export const manifestPath = (asOf: string) => `${RELEASES_DIR}/irs-${asOf}.json`;
export const reviewedPath = (asOf: string) => `${RELEASES_DIR}/irs-${asOf}.reviewed.json`;

/** The SQL files of a folder in load order: by name, with p2 before p10. Anything that is not .sql is left out. */
export function partOrder(files: string[]): string[] {
  return files
    .filter((f) => /\.sql$/i.test(f))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }));
}

type WatchFile = { key?: unknown; sha256?: unknown; posted_on?: unknown };
/** The IRS files and their hashes from a watch report (pipeline/irs_watch.py). A report with none gives none. */
export function inputsFromWatch(watch: unknown): { inputs: Input[]; rebuild_with: string | null } {
  const w = (watch ?? {}) as { files?: WatchFile[]; national_files?: WatchFile[]; national_rebuild?: { rebuild_with?: unknown } | null };
  const seen = new Set<string>();
  const inputs: Input[] = [];
  for (const f of [...(Array.isArray(w.files) ? w.files : []), ...(Array.isArray(w.national_files) ? w.national_files : [])]) {
    if (typeof f?.key !== "string" || typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256) || seen.has(f.key)) continue;
    seen.add(f.key);
    inputs.push({ key: f.key, sha256: f.sha256, posted_on: isDay(f.posted_on) ? f.posted_on : null });
  }
  const how = w.national_rebuild?.rebuild_with;
  return { inputs, rebuild_with: typeof how === "string" ? how : null };
}

export function manifestOf(o: { asOf: string; madeOn: string; parts: Part[]; watch?: unknown }): Manifest {
  const order = partOrder(o.parts.map((p) => p.file));
  if (!order.length) throw new Error("no .sql part to load");
  if (new Set(order).size !== order.length) throw new Error("two parts have the same name");
  const by = new Map(o.parts.map((p) => [p.file, p]));
  return { as_of: o.asOf, branch: branchName(o.asOf), made_on: o.madeOn, parts: order.map((f) => by.get(f)!), ...inputsFromWatch(o.watch) };
}

/**
 * Why the files on disk are not the files the manifest names. An empty list means every part is there, byte for
 * byte, and nothing else is. A load is refused on any reason.
 */
export function checkParts(m: Pick<Manifest, "parts">, onDisk: Part[]): string[] {
  const reasons: string[] = [];
  const disk = new Map(onDisk.map((p) => [p.file, p]));
  for (const p of m.parts) {
    const d = disk.get(p.file);
    if (!d) reasons.push(`${p.file} is not in the folder`);
    else if (d.sha256 !== p.sha256) reasons.push(`${p.file} is not the file that was reviewed (SHA-256 ${d.sha256.slice(0, 12)}, the manifest says ${p.sha256.slice(0, 12)})`);
  }
  const named = new Set(m.parts.map((p) => p.file));
  for (const d of onDisk) if (!named.has(d.file)) reasons.push(`${d.file} is in the folder and not in the manifest`);
  return reasons;
}

export type Touches = "nothing" | "this folder" | "GitHub" | "a preview backend" | "production data";
export type Step = {
  phase: Phase;
  what: string;
  /** The command, or null for a step the script does itself (writing a file, reading a public address). */
  cmd: string[] | null;
  touches: Touches;
  /** Printed for a person to run. The script never runs it, with or without --apply. */
  byHand?: boolean;
};

export type PlanInput = { asOf: string; parts: string[]; partsDir: string; branchArn?: string; pr?: string; base?: string };

/** Every step of one release, in order. Printing this runs nothing. */
export function plan(o: PlanInput): Step[] {
  const branch = branchName(o.asOf);
  const base = o.base ?? "main";
  const arn = o.branchArn || "<branch-arn>";
  const pr = o.pr || "<pull request number>";
  const file = (p: string) => `${o.partsDir.replace(/[\\/]+$/, "")}/${p}`;
  const seed = (to: string[]) => partOrder(o.parts).map((p) => ["aws", "amplifygen3", "backend", "seed", ...to, "--file", file(p)]);
  const title = `Data release: IRS files of ${o.asOf}`;
  return [
    { phase: "open", what: "Start the branch for this file", cmd: ["git", "switch", "-c", branch, base], touches: "this folder" },
    { phase: "open", what: `Write the manifest: the SHA-256 of each part and each IRS file (${manifestPath(o.asOf)})`, cmd: null, touches: "this folder" },
    { phase: "open", what: "Commit the manifest", cmd: ["git", "add", manifestPath(o.asOf)], touches: "this folder" },
    { phase: "open", what: "Commit the manifest", cmd: ["git", "commit", "-m", title], touches: "this folder" },
    { phase: "open", what: "Push the branch", cmd: ["git", "push", "-u", "origin", branch], touches: "GitHub" },
    { phase: "open", what: "Open the pull request", cmd: ["gh", "pr", "create", "--base", base, "--head", branch, "--title", title, "--body-file", "<a file the script writes>"], touches: "GitHub" },
    { phase: "load", what: "Find the branch's own backend and its address (read only)", cmd: ["aws", "amplifygen3", "branch", "list", "--env", "preview"], touches: "nothing", byHand: true },
    ...seed(["--env", "preview", "--branch-arn", arn]).map((cmd, i): Step => ({ phase: "load", what: `Load part ${i + 1} into the branch's own backend, after its SHA-256 matches the manifest`, cmd, touches: "a preview backend" })),
    { phase: "report", what: "Read the branch's summary, the live summary and the branch build's back-test (three public reads)", cmd: null, touches: "nothing" },
    { phase: "report", what: `Keep what was reviewed (${reviewedPath(o.asOf)})`, cmd: null, touches: "this folder" },
    { phase: "report", what: "Commit what was reviewed, so the merged pull request holds it", cmd: ["git", "add", reviewedPath(o.asOf)], touches: "this folder" },
    { phase: "report", what: "Commit what was reviewed, so the merged pull request holds it", cmd: ["git", "commit", "-m", `Reviewed summary for the IRS files of ${o.asOf}`], touches: "this folder" },
    { phase: "report", what: "Push it", cmd: ["git", "push", "origin", branch], touches: "GitHub" },
    { phase: "report", what: "Post the difference, the checks, the checksum and the back-test on the pull request", cmd: ["gh", "pr", "comment", pr, "--body-file", "<a file the script writes>"], touches: "GitHub" },
    { phase: "promote", what: "Check that the pull request is merged (read only). Without a merge nothing is loaded", cmd: ["gh", "pr", "view", pr, "--json", "state,mergedAt,headRefName"], touches: "nothing" },
    ...seed(["--env", "production"]).map((cmd, i): Step => ({ phase: "promote", what: `Load part ${i + 1} into production, after its SHA-256 matches the manifest again`, cmd, touches: "production data" })),
    { phase: "promote", what: "Read the live summary and compare its row checksum with the reviewed one", cmd: null, touches: "nothing" },
    { phase: "close", what: "Delete the branch's backend (check the flags with --help first)", cmd: ["aws", "amplifygen3", "branch", "delete", "--branch-arn", arn], touches: "a preview backend", byHand: true },
    { phase: "close", what: "Delete the git branch on GitHub", cmd: ["git", "push", "origin", "--delete", branch], touches: "GitHub", byHand: true },
  ];
}

export type BacktestAnswer = { as_of?: string; sample?: number; flagged?: number; cancelled?: number; missed?: number; source?: string | null };
type Short = Pick<ReleaseSummary, "as_of" | "groups" | "cancelled" | "checksum">;
export type Reviewed = {
  as_of: string;
  branch: string;
  branch_url: string;
  read_at: string;
  build: Short;
  live: Short;
  /** One plain sentence, the same one /status shows under "Next release". */
  difference: string;
  moved_at_least: number;
  checks: { name: string; ok: boolean; detail: string }[];
  /** The checks that hold this release. Empty when all pass. */
  held: string[];
  backtest: { as_of: string; sample: number; flagged: number; cancelled: number; missed: number } | null;
};

const short = (s: ReleaseSummary): Short => ({ as_of: s.as_of, groups: s.groups, cancelled: s.cancelled, checksum: s.checksum });
const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/** What a reviewer is shown: the branch's loaded data against the live site's. */
export function review(o: { manifest: Pick<Manifest, "as_of" | "branch">; next: ReleaseSummary; live: ReleaseSummary; backtest?: BacktestAnswer | null; branchUrl: string; readAt: string }): Reviewed {
  const diff = releaseDiff(o.next, o.live);
  const checks = [
    { name: "The branch holds the files the manifest names", ok: o.next.as_of === o.manifest.as_of, detail: `branch ${o.next.as_of}, manifest ${o.manifest.as_of}` },
    ...reviewGates(o.next, o.live),
  ];
  const b = o.backtest;
  return {
    as_of: o.manifest.as_of,
    branch: o.manifest.branch,
    branch_url: o.branchUrl,
    read_at: o.readAt,
    build: short(o.next),
    live: short(o.live),
    difference: diff.same ? "Nothing: the same files, the same counts and the same row checksum." : diffLine(diff),
    moved_at_least: diff.same ? 0 : diff.movedAtLeast,
    checks,
    held: checks.filter((c) => !c.ok).map((c) => c.name),
    backtest: b && typeof b.as_of === "string" && whole(b.sample) && whole(b.flagged) && whole(b.cancelled) ? { as_of: b.as_of, sample: b.sample, flagged: b.flagged, cancelled: b.cancelled, missed: whole(b.missed) ? b.missed : 0 } : null,
  };
}

const n = (x: number) => x.toLocaleString("en-US");

/** The comment posted on the pull request. Every figure comes from the two summaries, the back-test or the manifest. */
export function prComment(r: Reviewed, m: Manifest): string {
  const lines = [
    `## Data release: IRS files of ${r.as_of}`,
    "",
    `Loaded into this branch's own backend (${r.branch_url}) and read on ${r.read_at}. The branch started empty, so this is a full load of the files below.`,
    "",
    `**What changes against the live site:** ${r.difference}`,
    ...(r.moved_at_least ? [`At least ${n(r.moved_at_least)} groups change label.`] : []),
    "",
    "| | This branch | Live |",
    "|---|---|---|",
    `| IRS files of | ${r.build.as_of} | ${r.live.as_of} |`,
    `| Groups | ${n(r.build.groups)} | ${n(r.live.groups)} |`,
    `| Cancelled groups that left the master file | ${n(r.build.cancelled)} | ${n(r.live.cancelled)} |`,
    `| Row checksum | \`${r.build.checksum}\` | \`${r.live.checksum}\` |`,
    "",
    "### Checks",
    ...r.checks.map((c) => `- ${c.ok ? "pass" : "HOLD"}: ${c.name} (${c.detail})`),
    "",
    "### Back-test of the date rule in this branch's build",
    r.backtest
      ? `${n(r.backtest.cancelled)} of ${n(r.backtest.flagged)} flagged groups were later cancelled by the IRS${r.backtest.flagged ? ` (${Math.round((100 * r.backtest.cancelled) / r.backtest.flagged)}%)` : ""}, in a ${n(r.backtest.sample)} group sample of the ${r.backtest.as_of} test. Cancelled groups the rule did not flag: ${n(r.backtest.missed)}.`
      : "Not read: the branch's address did not answer /api/app/backtest.",
    "",
    "### The bytes that were loaded",
    "| File | Bytes | SHA-256 |",
    "|---|---|---|",
    ...m.parts.map((p) => `| ${p.file} | ${n(p.bytes)} | \`${p.sha256}\` |`),
    ...(m.inputs.length ? ["", "Built from these IRS files:", ...m.inputs.map((i) => `- ${i.key}${i.posted_on ? `, posted ${i.posted_on}` : ""}: \`${i.sha256}\``)] : []),
    ...(m.rebuild_with ? ["", `Rebuild them with: \`${m.rebuild_with}\``] : []),
    "",
    r.held.length
      ? `**Held.** ${r.held.length === 1 ? "One check holds" : `${r.held.length} checks hold`} this release: ${r.held.join("; ")}. It stays on this branch until each is explained.`
      : "**Every check passes.** Merging this pull request approves loading these same files into production. A file whose SHA-256 differs from the list above is refused.",
  ];
  return `${lines.join("\n")}\n`;
}

export type PrState = { state?: unknown; mergedAt?: unknown; headRefName?: unknown };

/**
 * Whether the reviewed files may be loaded into production. All of: the pull request for this branch is merged, the
 * review found no held check, the review is of this manifest, and the files on disk are the reviewed bytes.
 */
export function mayLoadProduction(o: { pr: PrState | null; manifest: Manifest; reviewed: Reviewed | null; onDisk: Part[] }): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!o.pr) reasons.push("the pull request could not be read");
  else {
    if (o.pr.headRefName !== o.manifest.branch) reasons.push(`the pull request is for ${String(o.pr.headRefName ?? "another branch")}, and this release is ${o.manifest.branch}`);
    if (o.pr.state !== "MERGED" || typeof o.pr.mergedAt !== "string" || !o.pr.mergedAt) reasons.push("the pull request is not merged");
  }
  if (!o.reviewed) reasons.push("no reviewed summary was kept for this release");
  else {
    if (o.reviewed.as_of !== o.manifest.as_of || o.reviewed.branch !== o.manifest.branch) reasons.push("the reviewed summary is for another release");
    if (o.reviewed.held.length) reasons.push(`the review held this release: ${o.reviewed.held.join("; ")}`);
    if (!/^[0-9a-f]{16}$/.test(o.reviewed.build.checksum ?? "")) reasons.push("the reviewed summary has no row checksum");
  }
  reasons.push(...checkParts(o.manifest, o.onDisk));
  return { ok: reasons.length === 0, reasons };
}

/** After the production load: do the two loads hold the same card for every group? */
export function sameLoad(reviewed: Pick<Reviewed, "build">, liveAfter: Pick<ReleaseSummary, "as_of" | "groups" | "cancelled" | "checksum">): { ok: boolean; line: string } {
  const b = reviewed.build;
  const ok = liveAfter.checksum === b.checksum && liveAfter.as_of === b.as_of && liveAfter.groups === b.groups && liveAfter.cancelled === b.cancelled;
  return {
    ok,
    line: ok
      ? `The two loads match: IRS files of ${b.as_of}, ${n(b.groups)} groups, row checksum ${b.checksum} on the branch and on the live site.`
      : `The two loads differ: the branch had ${n(b.groups)} groups and row checksum ${b.checksum}; the live site now has ${n(liveAfter.groups)} groups and ${liveAfter.checksum}. Look before any visitor relies on it.`,
  };
}

/** One step as a line a person can read and paste. */
export function stepLine(s: Step, i: number): string {
  const cmd = s.cmd ? s.cmd.map((a) => (/[\s"<>]/.test(a) ? `"${a}"` : a)).join(" ") : "(the script does this itself)";
  return `${String(i + 1).padStart(2)}. [${s.phase}] ${s.what}\n    ${cmd}\n    changes: ${s.touches}${s.byHand ? "; by hand, the script never runs it" : ""}`;
}
