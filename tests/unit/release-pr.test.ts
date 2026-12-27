import { describe, expect, it } from "vitest";
import type { ReleaseSummary } from "@/lib/release-diff";
import {
  branchName, checkParts, inputsFromWatch, isDay, manifestOf, manifestPath, mayLoadProduction, partOrder, plan, prComment, review, reviewedPath, sameLoad, stepLine,
  type Part,
} from "../../scripts/release-pr-lib";

// A monthly IRS file as a branch and a pull request (scripts/release-pr.ts). These are the parts with no command in
// them: what gets named, what gets refused, what a reviewer is shown, and when production may be loaded.
const AS_OF = "2026-12-17";
const sha = (c: string) => c.repeat(64);
const parts: Part[] = [
  { file: "p000.sql", bytes: 1200, sha256: sha("a") },
  { file: "p001.sql", bytes: 3400, sha256: sha("b") },
  { file: "p010.sql", bytes: 560, sha256: sha("c") },
];
const watch = {
  files: [{ key: "bmf", sha256: sha("1"), posted_on: "2026-12-17" }, { key: "epostcard", sha256: sha("2"), posted_on: "2026-12-14" }, { key: "revocation", sha256: "not a hash" }],
  national_files: [{ key: "eo1", sha256: sha("3"), posted_on: "yesterday" }, { key: "bmf", sha256: sha("9") }],
  national_rebuild: { rebuild_with: "python -I pipeline/build_national.py --as-of 2026-12-17 --today 2026-12-21 --georgia eo_ga.csv" },
};
const manifest = manifestOf({ asOf: AS_OF, madeOn: "2026-12-21", parts, watch });
const live: ReleaseSummary = { as_of: "2026-12-08", built_at: "2026-12-10T00:00:00Z", groups: 290900, cancelled: 151180, by_label: { "All good": 200000, "2 years missing": 67407 }, by_state: { GA: 63316, AL: 9000 }, checksum: "00112233aabbccdd" };
const next: ReleaseSummary = { as_of: AS_OF, built_at: "2026-12-21T00:00:00Z", groups: 291400, cancelled: 151900, by_label: { "All good": 200300, "2 years missing": 67607 }, by_state: { GA: 63416, AL: 9400 }, checksum: "ffeeddcc99887766" };
const backtest = { as_of: "2025-11-16", sample: 200, flagged: 200, cancelled: 126, missed: 0, agreement_percent: 63, source: "abc" };
const reviewed = review({ manifest, next, live, backtest, branchUrl: "https://pr-12--third-strike.amplify.app", readAt: "2026-12-21T15:00:00.000Z" });
const merged = { state: "MERGED", mergedAt: "2026-12-22T10:00:00Z", headRefName: `data/irs-${AS_OF}` };

describe("naming one release", () => {
  it("takes a real day and nothing else", () => {
    expect(isDay("2026-12-17")).toBe(true);
    for (const bad of ["2026-13-01", "2026-02-30", "17-12-2026", "2026-12-17; rm -rf .", "", null, 20261217]) expect(isDay(bad)).toBe(false);
    expect(() => branchName("main")).toThrow();
  });

  it("names the branch and its two files after the IRS file date", () => {
    expect(branchName(AS_OF)).toBe("data/irs-2026-12-17");
    expect(manifestPath(AS_OF)).toBe("pipeline/releases/irs-2026-12-17.json");
    expect(reviewedPath(AS_OF)).toBe("pipeline/releases/irs-2026-12-17.reviewed.json");
  });
});

describe("the manifest", () => {
  it("lists the SQL parts in load order, p2 before p10, and nothing that is not SQL", () => {
    expect(partOrder(["p10.sql", "counts.json", "p2.sql", "cancelled-1.sql", "P1.SQL", "notes.txt"])).toEqual(["cancelled-1.sql", "P1.SQL", "p2.sql", "p10.sql"]);
    expect(manifest.parts.map((p) => p.file)).toEqual(["p000.sql", "p001.sql", "p010.sql"]);
    expect(manifest).toMatchObject({ as_of: AS_OF, branch: "data/irs-2026-12-17", made_on: "2026-12-21" });
  });

  it("carries the IRS files' own hashes from the watch report, each once, and drops what is not a hash", () => {
    expect(manifest.inputs).toEqual([
      { key: "bmf", sha256: sha("1"), posted_on: "2026-12-17" },
      { key: "epostcard", sha256: sha("2"), posted_on: "2026-12-14" },
      { key: "eo1", sha256: sha("3"), posted_on: null },
    ]);
    expect(manifest.rebuild_with).toContain("build_national.py");
    expect(inputsFromWatch(null)).toEqual({ inputs: [], rebuild_with: null });
    expect(inputsFromWatch({ files: "none" })).toEqual({ inputs: [], rebuild_with: null });
  });

  it("is refused with no part, or with two parts of one name", () => {
    expect(() => manifestOf({ asOf: AS_OF, madeOn: "2026-12-21", parts: [] })).toThrow("no .sql part");
    expect(() => manifestOf({ asOf: AS_OF, madeOn: "2026-12-21", parts: [parts[0], parts[0]] })).toThrow("same name");
  });
});

describe("the files on disk against the manifest", () => {
  it("pass only when every part is there, byte for byte, and nothing else is", () => {
    expect(checkParts(manifest, parts)).toEqual([]);
    expect(checkParts(manifest, [...parts].reverse())).toEqual([]);
  });

  it("name a changed part, an absent part and a part nobody reviewed", () => {
    const changed = checkParts(manifest, [parts[0], { ...parts[1], sha256: sha("e") }, parts[2]]);
    expect(changed).toHaveLength(1);
    expect(changed[0]).toContain("p001.sql is not the file that was reviewed");
    expect(checkParts(manifest, parts.slice(0, 2))).toEqual(["p010.sql is not in the folder"]);
    expect(checkParts(manifest, [...parts, { file: "p011.sql", bytes: 1, sha256: sha("f") }])).toEqual(["p011.sql is in the folder and not in the manifest"]);
  });
});

describe("the plan", () => {
  const steps = plan({ asOf: AS_OF, parts: parts.map((p) => p.file), partsDir: "pipeline/data/parts/", branchArn: "arn:branch/abc", pr: "12" });
  const cmds = steps.filter((s) => s.cmd).map((s) => s.cmd!.join(" "));

  it("goes open, load, report, promote, close, and never back", () => {
    const order = ["open", "load", "report", "promote", "close"];
    const seen = steps.map((s) => order.indexOf(s.phase));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(new Set(steps.map((s) => s.phase)).size).toBe(5);
  });

  it("loads each part into the branch's own backend, and never into the shared preview backend", () => {
    const loads = steps.filter((s) => s.phase === "load" && s.touches === "a preview backend");
    expect(loads.map((s) => s.cmd!.join(" "))).toEqual(parts.map((p) => `aws amplifygen3 backend seed --env preview --branch-arn arn:branch/abc --file pipeline/data/parts/${p.file}`));
  });

  it("touches production only in the promote phase, after the check that the pull request is merged", () => {
    const first = steps.findIndex((s) => s.touches === "production data");
    const view = steps.findIndex((s) => s.cmd?.join(" ").startsWith("gh pr view 12"));
    expect(view).toBeGreaterThan(-1);
    expect(first).toBeGreaterThan(view);
    for (const s of steps.filter((x) => x.touches === "production data")) expect(s.phase).toBe("promote");
    expect(cmds.filter((c) => c.includes("--env production"))).toEqual(parts.map((p) => `aws amplifygen3 backend seed --env production --file pipeline/data/parts/${p.file}`));
  });

  it("leaves every delete to a person", () => {
    const deletes = steps.filter((s) => s.cmd?.some((a) => a === "delete" || a === "--delete"));
    expect(deletes).toHaveLength(2);
    for (const s of deletes) expect(s.byHand).toBe(true);
  });

  it("holds no deploy, no promote of a deployment, no reset and no force", () => {
    for (const c of cmds) expect(c).not.toMatch(/amplifygen3 deploy|deployment promote|env edit|--allow-destroy|--force|reset|db query/);
  });

  it("shows a placeholder where the backend or the pull request is not known yet", () => {
    const open = plan({ asOf: AS_OF, parts: ["p0.sql"], partsDir: "parts" });
    expect(open.find((s) => s.phase === "load" && s.touches === "a preview backend")!.cmd).toContain("<branch-arn>");
    expect(stepLine(open[0], 0)).toContain("git switch -c data/irs-2026-12-17 main");
    expect(stepLine(open.at(-1)!, 4)).toContain("by hand, the script never runs it");
  });
});

describe("what a reviewer is shown", () => {
  it("is the difference, the checks, both checksums and the back-test, each from what was read", () => {
    expect(reviewed.held).toEqual([]);
    expect(reviewed.checks).toHaveLength(5);
    expect(reviewed.build).toEqual({ as_of: AS_OF, groups: 291400, cancelled: 151900, checksum: "ffeeddcc99887766" });
    expect(reviewed.backtest).toEqual({ as_of: "2025-11-16", sample: 200, flagged: 200, cancelled: 126, missed: 0 });
    const text = prComment(reviewed, manifest);
    expect(text).toContain("## Data release: IRS files of 2026-12-17");
    expect(text).toContain("+500 groups");
    expect(text).toContain("| Groups | 291,400 | 290,900 |");
    expect(text).toContain("| Row checksum | `ffeeddcc99887766` | `00112233aabbccdd` |");
    expect(text).toContain("126 of 200 flagged groups were later cancelled by the IRS (63%), in a 200 group sample of the 2025-11-16 test.");
    expect(text).toContain(`| p001.sql | 3,400 | \`${sha("b")}\` |`);
    expect(text).toContain("**Every check passes.**");
    expect(text).toContain("The branch started empty, so this is a full load");
  });

  it("never gives a percentage without the counts behind it, and has no dash or emoji", () => {
    const text = prComment(reviewed, manifest);
    for (const m of text.matchAll(/\d+(\.\d+)?%/g)) {
      const line = text.split("\n").find((l) => l.includes(m[0]))!;
      expect(line).toMatch(/\d[\d,]* of [\d,]+|from [\d,]+|largest drop/);
    }
    expect(text).not.toMatch(/[–—]/);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("holds a release that fails a check, and says which", () => {
    const shrunk = review({ manifest, next: { ...next, groups: 200000, by_state: { GA: 63416 } }, live, backtest: null, branchUrl: "https://x.example", readAt: "2026-12-21T15:00:00.000Z" });
    expect(shrunk.held).toEqual(["Total within 5%", "Every loaded state is there"]);
    const text = prComment(shrunk, manifest);
    expect(text).toContain("**Held.** 2 checks hold this release");
    expect(text).toContain("- HOLD: Every loaded state is there (absent: AL)");
    expect(text).toContain("Not read: the branch's address did not answer /api/app/backtest.");
    expect(text).not.toContain("Merging this pull request approves");
  });

  it("holds a branch that was loaded with another month's files", () => {
    const other = review({ manifest, next: { ...next, as_of: "2026-11-12" }, live: { ...live, as_of: "2026-11-01" }, backtest, branchUrl: "https://x.example", readAt: "2026-12-21T15:00:00.000Z" });
    expect(other.held).toEqual(["The branch holds the files the manifest names"]);
  });

  it("says so when the branch and the live site already agree", () => {
    const same = review({ manifest, next: { ...live, as_of: AS_OF }, live: { ...live, as_of: AS_OF }, backtest, branchUrl: "https://x.example", readAt: "2026-12-21T15:00:00.000Z" });
    expect(same.difference).toBe("Nothing: the same files, the same counts and the same row checksum.");
    expect(same.moved_at_least).toBe(0);
  });
});

describe("loading production", () => {
  it("is allowed when the pull request is merged, nothing was held and the files are the reviewed bytes", () => {
    expect(mayLoadProduction({ pr: merged, manifest, reviewed, onDisk: parts })).toEqual({ ok: true, reasons: [] });
  });

  it("is refused for an open or closed pull request, or one for another branch", () => {
    for (const pr of [{ ...merged, state: "OPEN", mergedAt: null }, { ...merged, state: "CLOSED", mergedAt: null }, { ...merged, mergedAt: "" }, null]) {
      expect(mayLoadProduction({ pr, manifest, reviewed, onDisk: parts }).ok).toBe(false);
    }
    const other = mayLoadProduction({ pr: { ...merged, headRefName: "data/irs-2026-11-12" }, manifest, reviewed, onDisk: parts });
    expect(other.reasons[0]).toContain("the pull request is for data/irs-2026-11-12");
  });

  it("is refused with no review, a held review, a review of another release, or a changed file", () => {
    expect(mayLoadProduction({ pr: merged, manifest, reviewed: null, onDisk: parts }).reasons).toEqual(["no reviewed summary was kept for this release"]);
    const held = { ...reviewed, held: ["Total within 5%"] };
    expect(mayLoadProduction({ pr: merged, manifest, reviewed: held, onDisk: parts }).reasons).toEqual(["the review held this release: Total within 5%"]);
    expect(mayLoadProduction({ pr: merged, manifest, reviewed: { ...reviewed, as_of: "2026-11-12" }, onDisk: parts }).ok).toBe(false);
    expect(mayLoadProduction({ pr: merged, manifest, reviewed: { ...reviewed, build: { ...reviewed.build, checksum: "" } }, onDisk: parts }).ok).toBe(false);
    const swapped = mayLoadProduction({ pr: merged, manifest, reviewed, onDisk: [parts[0], parts[1], { ...parts[2], sha256: sha("d") }] });
    expect(swapped.ok).toBe(false);
    expect(swapped.reasons[0]).toContain("p010.sql is not the file that was reviewed");
  });
});

describe("after the production load", () => {
  it("the two loads match only when the row checksum and the counts are the reviewed ones", () => {
    const ok = sameLoad(reviewed, next);
    expect(ok.ok).toBe(true);
    expect(ok.line).toContain("The two loads match: IRS files of 2026-12-17, 291,400 groups, row checksum ffeeddcc99887766");
    expect(sameLoad(reviewed, { ...next, checksum: "0000000000000000" }).ok).toBe(false);
    expect(sameLoad(reviewed, { ...next, groups: 291399 }).ok).toBe(false);
    expect(sameLoad(reviewed, live).line).toContain("The two loads differ");
  });
});
