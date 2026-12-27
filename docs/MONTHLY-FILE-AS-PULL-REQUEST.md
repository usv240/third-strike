# A monthly IRS file, reviewed as a pull request

**Status on December 25, 2026: prepared, never used.** A script, a library of pure logic and unit tests exist. No branch, pull request, backend or load has been made with them, and no monthly file has gone through this path. This page says what is prepared and where its limits are. The way a release goes live today is in [RELEASE.md](RELEASE.md).

## What happens today

The weekly watch finds a newer IRS file, rebuilds every card and signs a report. The rebuilt parts are loaded into the preview copy. The Status page shows the difference between preview and production and runs four checks. The owner reads the difference and loads the same parts into production.

That review happens on the Status page and in a terminal. It leaves a signed report and a row checksum, and no written record of who read the difference or when.

## What the prepared path changes

Each monthly file becomes a git branch and a pull request. [`scripts/release-pr.ts`](../scripts/release-pr.ts) is the runner, [`scripts/release-pr-lib.ts`](../scripts/release-pr-lib.ts) holds the pure logic, and [`tests/unit/release-pr.test.ts`](../tests/unit/release-pr.test.ts) tests it. Nothing changes unless `--apply` is given.

The steps, one verb each:

1. **open.** `npx tsx scripts/release-pr.ts open --as-of <date> --parts <folder> [--watch watch.json] --apply` makes the branch `data/irs-<date>`, a manifest `pipeline/releases/irs-<date>.json` with the SHA-256 of every SQL part and every IRS input file, a commit, a push and a pull request. The SQL parts are git-ignored, so the manifest is what the pull request shows.
2. **Find the branch's backend.** A person finds the branch's own backend with `aws amplifygen3 branch list --env preview`.
3. **load.** `npx tsx scripts/release-pr.ts load --as-of <date> --parts <folder> --branch-arn <arn> --apply` loads the parts into that branch's backend, after each file's hash matches the manifest. It refuses to run without `--branch-arn`, so it cannot load the shared preview backend.
4. **report.** `npx tsx scripts/release-pr.ts report --as-of <date> --branch-url <address> [--pr <n> --apply]` reads the summary from the branch and from the live site and runs five checks: the files are the ones in the manifest, the files are no older, the total is within 5%, every loaded state is there, and no label loses more than a fifth. It writes the reviewed summary to the branch and posts it as a comment. The reviewed summary is kept as a file because the preview address stops serving when the pull request is merged or closed.
5. **promote.** `npx tsx scripts/release-pr.ts promote --as-of <date> --parts <folder> --pr <n> --apply` loads production only when the pull request for this branch is merged, the reviewed summary shows no held check, and the files on disk still match the manifest. Otherwise it says "Production was not touched".
6. **check and close.** `npx tsx scripts/release-pr.ts check --as-of <date>` compares the live row checksum with the reviewed one. `npx tsx scripts/release-pr.ts close --as-of <date> --branch-arn <arn>` prints the two delete commands for a person. The script deletes nothing.

A dry command that changes nothing: `npx tsx scripts/release-pr.ts plan --as-of 2026-12-17 --parts pipeline/data/parts`.

Merging the pull request is the approval. The gain is a public, dated record of each data release: what changed, which checks ran, and who approved it.

## Limits to say out loud

- **It has never been used.** The steps above are checked by unit tests only.
- **A branch starts empty.** Loading a branch is a full load of the file, and it is separate from production's data.
- **"Promote" for data means loading the same file again** into production. The row checksum is what shows the two loads match.

## Not yet checked

Each of these is to be checked before the first real use:

- That the app is linked to GitHub in Amplify, so a pull request gets its own backend.
- The exact flags of `aws amplifygen3 branch list` and `branch delete`.
- Whether a national load fits a branch backend on the free plan.
- That `/api/app/release-summary` is cached for up to an hour, so the live checksum can be stale right after a load.

## What has to be true before this page changes

- The owner has said yes.
- The four points under "Not yet checked" have been checked.
- One real monthly file has gone through a pull request from start to merge, and that pull request is linked here and on the Status page.

Until then, the README and the article describe the five-step release in [RELEASE.md](RELEASE.md), which is what runs today.
