# The promotion gate

**Status on December 25, 2026: built and unit-tested. It has never run against a deployment.** Automatic promotion on production has not been changed, so today every deploy still goes live at once. This is a promotion gate. It is not a canary and it is not a rollback. When the gate has run on one real release, this page will carry the run, the date and the result.

## What happens today

The builder deploys from their own machine with the Amplify CLI: first to the preview copy (`aws amplifygen3 deploy`), then to production (`aws amplifygen3 deploy -e production`). A production deploy serves visitors as soon as it finishes. The API tests, the browser tests and the six tries then run against the live site on the next push ([TESTING.md](TESTING.md)). So today the check on production comes after visitors already have the new build.

Two things already stand between a code change and a wrong date:

- The date guard and the verdict guard in Postgres refuse any stored card that differs from the rule, whatever the code does ([RULES.md](RULES.md#the-answer-is-held-by-the-database)).
- `npm run check` runs the unit tests before a push, and the `live` workflow runs the API tests, the browser tests and the six tries after it.

## What the gate adds

One step between "built" and "serving visitors". With automatic promotion off, a production deploy builds without going live. [`scripts/promotion-gate.mjs`](../scripts/promotion-gate.mjs) asks that build five things at its own address, and promotes it only when all five held:

1. `source`: the build's source hash is the one expected.
2. `backtest`: `GET /api/app/backtest` on that build returns at least the floor: 126 of 200 flagged groups later cancelled by the IRS (63%), in a 200 group sample of the November 16, 2025 test, none missed.
3. `tries`: the tries to change an answer leave the answer unchanged ([`scripts/roles-check.mjs`](../scripts/roles-check.mjs)).
4. `api`: the API contract tests pass against that address.
5. `browser`: the browser tests pass against that address.

The unit tests for the gate are in [`tests/unit/promotion-gate.test.ts`](../tests/unit/promotion-gate.test.ts) and [`tests/unit/backtest.test.ts`](../tests/unit/backtest.test.ts).

After the next deploy, the Status page gains a "Promotion gate" row. It reads "Built, first run to come" until a gate result file (`pipeline/eval/promotion-gate.json`) is pushed to main. Then it shows the last result.

## Commands

- Checks only: `node scripts/promotion-gate.mjs --url https://<the build's own address>`
- Check, then promote when all five held: `node scripts/promotion-gate.mjs --url <address> --id <deployment id> --promote`
- Deploy, check, promote: `node scripts/promotion-gate.mjs --deploy --promote`
- Options: `--env production`, `--site`, `--out pipeline/eval/promotion-gate.json`, `--skip-api`, `--skip-browser` (refused with `--promote`), `--auto-promote-off`, `--json`.
- Exit codes: 0 ok, 1 held, 2 usage.
- The back-test sample is rebuilt with `node scripts/backtest-set.mjs` and checked with `node scripts/backtest-set.mjs --check`.
- Once, by the owner, before any of it works: `aws amplifygen3 env edit --auto-promote disable --env production`. The script never runs this command, and it refuses `--deploy` until the setting is confirmed.

## Limits

- **It has never run against a deployment.** Everything above is checked by unit tests only.
- **It tests new code against the same production data.** Promoting a build changes which build answers at the production address. The data stays as it is.
- **It does not move traffic in steps.** A build either goes to every visitor or to none.
- **It does not undo a migration.** A migration in the build has already run before the first check. Promoting does not rebuild, and a migration that has run stays run.
- **One reading is untested against real output.** The exact field names of `aws amplifygen3 deployment list --output json` have not been confirmed. The script reads them tolerantly.
- **The `tries` check may make a model call** on the deployment.
- **The result file has to be pushed to main** for the Status page to show it.
- **It does not replace a person reading a data release.** That review is a separate step ([RELEASE.md](RELEASE.md)).

## What has to be true before this page changes

- The owner has said yes to changing the production setting, and has turned automatic promotion off with the one command above.
- The gate has run on a real release.
- The Status page shows that run.

Until then, the README names the gate under "Known limits" as built and never run on a release, and the article does not list it among the things Third Strike does.
