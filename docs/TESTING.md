# Testing

What is tested, how to run each test, and what is not tested. The two-minute version is in the [README](../README.md).

## The counts, and how to check them

Counted on December 25, 2026 on the branch `five-of-five`. Run the commands to get today's counts.

| Tests | Count | Command that prints the count |
|---|---:|---|
| Unit tests | 588 in 49 files, all passing | `npx vitest run tests/unit` |
| Pipeline rule tests (Python) | 41 | `python -m pytest pipeline/tests --collect-only -q` |
| Browser tests | 90, each on a desktop and a phone: 180 runs | `npx playwright test --list` |

A few of the 180 browser runs are skipped because they check something only one of the two has, such as Tab order or the phone menu. The [daily run against production](https://github.com/usv240/third-strike/actions/workflows/live.yml) posts the counts each time.

## Every command

| Command | What it checks |
|---|---|
| `npm run check` | Route types (`next typegen`), types, lint, and the unit tests below, in one go. Works on a fresh clone. |
| `npm test` | The unit tests. The list of what they cover is below this table. |
| `node scripts/roles-check.mjs --local` | Who can change an answer or a date: requests as a visitor, tries to become a signed-in user and the site's own connection, then the same writes with each guard switched off (local stack, rolled back). Output in [`roles-check.md`](roles-check.md). |
| `npm run check:live` | The six tries against the production site, and the page's own reading of the database. Needs no key. CI runs it on every push. |
| `npm run test:rules` | The Python date rules (`pipeline/rules.py`), the national selection and the IRS watch's national gates. |
| `node scripts/bundle-secrets.mjs --site https://third-strike.amplify.app` | Reads every JavaScript file a visitor gets (or `--dir .next/static` for a local build) for AWS keys, private keys, IAM role ARNs, live API keys and the names of server-only settings. CI runs it on the live site, right after showing it catch a fake key planted in a scratch folder. |
| `node scripts/log-reconcile.mjs --site https://third-strike.amplify.app --env production` | Makes two tries on Try to change the answer and reads each one three ways: the reply, its line in the CloudWatch runtime log by request id, and the row Postgres stored (`GET /api/app/tamper?log=<n>`, where `changed` is a column Postgres computes). Needs read access to the log group; CI uses its OIDC role. |
| `node scripts/wait-for-deploy.mjs --site https://third-strike.amplify.app` | Waits until the live site was built from the same source as this checkout (`GET /api/version` holds a hash of `app`, `lib`, `components` and `content` stamped at build time), so the tests after a push check the new code. CI runs it first on every push. |
| `API_BASE=https://third-strike.amplify.app npm run test:api` | The public API and MCP server against a running site: every endpoint, headers, error shapes and all three MCP tools. |
| `BASE_URL=https://third-strike.amplify.app npm run test:e2e` | Browser tests on desktop and a phone (installed Chrome). The list of what they cover is below. CI posts the counts on each run, and the status page shows the latest. |

Leave out `API_BASE` or `BASE_URL` to test the local copy at http://localhost:3000.

## What the unit tests cover

- **Wording.** Every status rendered in English and Spanish with every date missing and with every date in place, so no sentence is written around a missing date. Card wording and the check-first sentence. The message "Send to the treasurer" fills in.
- **Dates.** Dates and business days: the browser copy of the date rule against the Python pipeline on 180 days. Fiscal tax years. The timeline and its holiday names. The day each form opens. Due dates that passed after the IRS file date. The rule in code against the rule in each migration.
- **Newer rules.** The card for a reinstated group (a new count from the year the IRS approved it) and for a third date long past (check the IRS record).
- **Search and lists.** Which search hit opens on Enter, from school names typed in full. The fast word search asking for every IRS spelling ("booster" or "boosters"). The pasted-list reader and its heading rule. The CSV reader and column guessing. List matching by school level and activity. Which district rows start ticked (an education foundation named for its place or a county the IRS file names, never a school of gymnastics). A CSV cell a spreadsheet would run as a formula, written as text.
- **API.** The 404, 405 and 401 answers on every route.
- **AI checks.** The claim, summary, advice and timing checks. The backup model.
- **The form.** The filled-in e-Postcard answers.
- **Reminders.** Calendar line folding. The email reminder plan and its 9 a.m. Eastern moments. How waiting reminders follow a newer IRS file: kept, set aside, added, the one note, and never a reminder due within the hour.
- **Signing.** 200 signatures made the way KMS makes them, each checked by the browser code and failing once a line changes.
- **Spanish.** The Spanish card, summary and letter: same colour, date and stamp as the English card for every status, no English words left, one Spanish paragraph per English one.

## What the browser tests cover

Search (including Enter on a name with no clear match), the group card, keyboard info notes, the theme, the phone menu, a whole list, the developer console, held tries to change an answer and a date, the tour, the any-state date calculator, the first Tab on the home page reaching the search, the day the sample's next form opens, the email reminder form, a signed copy of a card checked in the browser, the Spanish pages, and no sideways scroll on any main page.

## What is not tested

- **No person has tested it.** No treasurer has used the site on a real group, and no usability test with strangers has been run.
- **Spanish has not had a native reader's review.**
- **The back-test covers Georgia and two past years.** Other states are loaded but not back-tested.
- **The load test ran on the preview copy**, from one laptop, 20 seconds a step ([OBSERVABILITY.md](OBSERVABILITY.md)).
- **The AI measurements use small samples**: 200 past cases, with 23 and 32 picks in the key comparison ([RULES.md](RULES.md#the-ai-measured)).
- **The local stack steps in the README** were written from our own machine. No outside reviewer has run them on a clean one yet.

## Running it on your own machine, in full

The seven lines are in the [README](../README.md#run-it-yourself). The details:

- You need Node 22, Docker and the AWS CLI with `aws amplifygen3`. The lines are the same in bash and PowerShell.
- Run the four seed lines in a second terminal while `aws amplifygen3 local run` is up. Then open http://localhost:3000/org/sample.
- `seed/georgia-1.sql` and `seed/georgia-2.sql` are a 4,540-group slice of the public IRS files.
- `seed/cancelled-georgia-1.sql` and `seed/cancelled-georgia-2.sql` are the 7,306 Georgia groups the IRS cancelled in the last three years that have left its master file. http://localhost:3000/org/473866314 is one.
- Each is split in two because the local backend accepts a seed file of up to about 900 KB ([`pipeline/split_seed.py`](../pipeline/split_seed.py)).
- [`pipeline/build_seed.py`](../pipeline/build_seed.py) rebuilds the full Georgia seed from the IRS files it names.
- The second opinion needs Amazon Bedrock access in your AWS account. Everything else runs locally.

To deploy your own copy: `aws amplifygen3 create`, then `aws amplifygen3 deploy` (preview), then `aws amplifygen3 backend seed --env preview --file <seed>`. The cloud seed takes a whole file in one transaction.

## A walk by hand, about five minutes

1. Open https://third-strike.amplify.app/tour for the whole story on one page, or https://third-strike.amplify.app/org/sample for the card. The made-up group shows 2 years missing and a date to file by.
2. Press **More about this record**, then scroll to "Could this be wrong?" to see the two sides, the checked claims and the referee. If no run is stored yet, press **Get a second opinion**.
3. Open https://third-strike.amplify.app/bring-your-list and press **Run it** on "A messy real-world list".
4. Open https://third-strike.amplify.app/developers and press **Send request**.
5. Open https://third-strike.amplify.app/change-the-answer and press **Run all six**. Each try comes back with the database's own words and a Held stamp.
6. Back on the sample card, open **More about this record** and press **Get a signed copy** under "Keep a signed copy". The page says "Genuine. Your browser checked the signature", against an AWS KMS key whose fingerprint is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Where to look, by judging criterion

| Criterion | Where to look | What it shows |
|---|---|---|
| Innovation | [Try to change the answer](https://third-strike.amplify.app/change-the-answer), [Could this be wrong?](https://third-strike.amplify.app/org/sample#second-opinion), [a signed copy](https://third-strike.amplify.app/org/sample) | The last day to file, worked out for each group from public IRS files and held by a database rule. Six live attempts to change an answer, each showing which guard held. Two AIs argue from numbered IRS facts, code checks every claim and the measured rule has the last word. Each card can be signed with an AWS KMS key and checked in your own browser. |
| Craft | [The daily test run against production](https://github.com/usv240/third-strike/actions/workflows/live.yml), [How it is built](https://third-strike.amplify.app/stack), [Status](https://third-strike.amplify.app/status) | 588 unit tests, 41 pipeline tests and 90 browser tests. The browser tests run on a desktop and a phone against production every day. Against a second source, ProPublica's Nonprofit Explorer, 267 of 300 sampled groups have the same master file year (the other 33 are one year newer here, from a newer IRS file). The SQL copy of the date rule agrees with the Python pipeline on all 290,922 live rows (the 290,921 groups and the made-up sample). The weekly IRS watch on AWS Lambda rebuilds every state, and its signed part hashes match a laptop rebuild byte for byte. The Status page shows the site missing its own speed and error targets on December 25, 2026, with the cause of each error. |
| Usefulness | [Check a group](https://third-strike.amplify.app/check), [Check a whole list](https://third-strike.amplify.app/bring-your-list), [For school districts](https://third-strike.amplify.app/for-districts), [Developers](https://third-strike.amplify.app/developers) | 290,921 groups in 59 states and territories, the 158,380 groups the IRS cancelled in the last three years, and any other group from two answers. Free, no account. A date to file by, the steps, a calendar file, email reminders, and "Send to the treasurer" with the date filled in. Every group page also has a [Spanish version](https://third-strike.amplify.app/es/org/sample). No treasurer has used it yet. |
| Storytelling | [Two-minute tour](https://third-strike.amplify.app/tour), [Proof](https://third-strike.amplify.app/proof), [Found and fixed](found-and-fixed.md), [guides for a treasurer, a district office and a developer](guides/README.md) | One made-up booster club from "2 years missing" to its date. On past IRS files the rules flagged 75% of later Georgia cancellations in advance (1,926 of 2,570), against 42% for the usual rule. What an AI reviewer, set up as a strict contest judge, found on the live site, what changed and the test that guards each fix. |
