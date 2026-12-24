// Compares the build loaded in the preview site with what the live site holds, and runs the checks a build passes
// before it is offered for review. Read-only: two public GET requests.
//
//   npx tsx scripts/release-review.ts            # prints the difference; exit code 1 when a check holds the build
//   npx tsx scripts/release-review.ts --json     # the same as JSON
//
// The same comparison shows on /status ("Next release"). docs/RELEASE.md is the runbook around it.
import { diffLine, releaseDiff, reviewGates, type ReleaseSummary } from "../lib/release-diff";

const LIVE = process.env.LIVE_SITE ?? "https://third-strike.amplify.app";
const PREVIEW = process.env.PREVIEW_SITE ?? "https://preview-tdma--third-strike.amplify.app";

async function summary(site: string): Promise<ReleaseSummary> {
  const r = await fetch(`${site}/api/app/release-summary`, { headers: { "user-agent": "third-strike-release-review/1.0" }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${site} answered ${r.status}`);
  return (await r.json()) as ReleaseSummary;
}

async function main() {
  const [next, live] = await Promise.all([summary(PREVIEW), summary(LIVE)]);
  const diff = releaseDiff(next, live);
  const gates = reviewGates(next, live);
  const held = gates.filter((g) => !g.ok);

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ preview: next, live, diff, gates }, null, 2));
  } else {
    const n = (x: number) => x.toLocaleString("en-US");
    console.log(`Preview  IRS files of ${next.as_of}  ${n(next.groups)} groups  ${n(next.cancelled)} cancelled  checksum ${next.checksum}`);
    console.log(`Live     IRS files of ${live.as_of}  ${n(live.groups)} groups  ${n(live.cancelled)} cancelled  checksum ${live.checksum}`);
    console.log("");
    console.log(diff.same ? "Preview and live agree: same files, same counts, same row checksum." : `Difference: ${diffLine(diff)}`);
    if (!diff.same && diff.movedAtLeast) console.log(`At least ${n(diff.movedAtLeast)} groups change label.`);
    console.log("");
    for (const g of gates) console.log(`${g.ok ? "pass" : "HOLD"}  ${g.name}  (${g.detail})`);
    console.log("");
    console.log(
      diff.same
        ? "Nothing is waiting."
        : held.length
          ? "The build stays in preview until each held check is explained."
          : "Every check passes. Review the difference on the preview site, then load the same files into production (docs/RELEASE.md, step 5).",
    );
  }
  process.exit(held.length && !diff.same ? 1 : 0);
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(2);
});
