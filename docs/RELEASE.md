# How a new data release goes live

The IRS posts new files about once a month. A release here is one rebuild of every group's card from those files. It reaches visitors in five steps, and the live site shows where a release stands at every step on its [Status page](https://third-strike.amplify.app/status).

| Step | What happens | Where it runs | What it leaves behind |
|---|---|---|---|
| 1. Watch | Every Monday a job reads the IRS posting dates and compares them with the files loaded here. | AWS Lambda, started by Amazon EventBridge Scheduler. A GitHub workflow is the second runner. | A report signed with the site's AWS KMS key, stored by the site only after the signature checks out. |
| 2. Rebuild | When a file is newer, the job downloads it, rebuilds every card and checks the result: the rule tests, the Georgia rows, the total within 5%, every state present. | The same Lambda (about 90 seconds and 2 GB for the national files). | The SHA-256 of every input file and every SQL part, inside the signed report. |
| 3. Preview first | The rebuilt SQL parts are loaded into the preview site's database. | `aws amplifygen3 backend seed --env preview` | Preview serves the new cards at its own address. |
| 4. Compare | The live site reads preview's summary and shows the difference on /status under "Next release": groups added, cancelled groups, the change per label, the states whose counts change, and four checks. | `/api/app/release-summary` on both sites, and `npx tsx scripts/release-review.ts` on a laptop. | A plain sentence on /status that anyone can read while the build waits. |
| 5. Promote | After the owner reads the difference, the same SQL parts are loaded into production and the cache is refreshed. | `aws amplifygen3 backend seed --env production`, then a deploy. | Preview and live show the same row checksum again. |

## Groups already on the site

Outside Georgia the site holds the groups close to their date, and every school group and youth league. Two things follow when a new file comes in, and the rebuild handles both. It reads the groups the site holds ([`scripts/loaded-groups.sql`](../scripts/loaded-groups.sql)) with `--loaded`.

- **A group that filed keeps its page and gets its new answer.** Without this step it would no longer be close to its date, no SQL part would carry it, and its page would go on saying "2 years missing".
- **A form that first shows up after the group's last day is not called "All good".** The IRS files carry the year a form is for and leave out the day it was sent, and a late form does not stop the cancellation. The group keeps the answer it had, which asks the treasurer when the form went in, until the IRS list settles it or a year has gone by.

Both are held by tests in [`pipeline/tests/test_national.py`](../pipeline/tests/test_national.py).

## The summary and its checksum

`GET /api/app/release-summary` answers with what one site has loaded:

```json
{
  "as_of": "2026-12-08",
  "groups": 290921,
  "cancelled": 158380,
  "by_label": { "All good": 0, "2 years missing": 0 },
  "by_state": { "GA": 63315 },
  "checksum": "16 hex characters"
}
```

(The counts inside `by_label` are left at 0 in this example; the live answer carries the real ones.)

The checksum adds up a hash of each group's EIN, status, missing years, "File by" date and cancellation date, and of each cancelled group's dates. The order of rows does not matter. Two sites with the same checksum hold the same card for every group, so "Preview and live agree" on /status is a statement about every row and not only about totals.

## The four checks before review

[`lib/release-diff.ts`](../lib/release-diff.ts) holds them, and [`tests/unit/release-diff.test.ts`](../tests/unit/release-diff.test.ts) tests them:

1. The build's IRS files are no older than the live ones.
2. The total number of groups is within 5% of the live total.
3. Every state loaded on the live site is in the build.
4. No label ("All good", "2 years missing" and the rest) loses more than a fifth of its groups.

A build that passes reads "A build is waiting for review" on /status. A build that does not reads "A build is held for a closer look" and names the check.

## Why production is a reviewed step

A card tells a volunteer treasurer a date. The date guard in Postgres already refuses any stored card that differs from the rule, and the watch job already tests the rebuild. The review adds one more reader: a person who sees, in plain counts, what the new files change before any visitor does. Rolling back the website leaves the loaded data as it is, so each load is a deliberate step.

## Run it yourself

```bash
npx tsx scripts/release-review.ts          # the difference and the four checks
npx tsx scripts/release-review.ts --json   # the same as JSON
```

Both requests are public reads. The script exits with code 1 when a check holds the build.
