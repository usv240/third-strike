# Third Strike

**Live:** https://third-strike.amplify.app

[![check](https://github.com/usv240/third-strike/actions/workflows/check.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/check.yml) [![keep-awake](https://github.com/usv240/third-strike/actions/workflows/keep-awake.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/keep-awake.yml)

Small nonprofits such as PTAs, booster clubs and youth leagues keep their federal tax exemption by filing one short IRS form a year. If three years in a row go missing, the IRS cancels the exemption automatically ([IRS](https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption)). About 64,000 US groups lost their status this way in 2024 alone ([IRS revocation list](https://apps.irs.gov/pub/epostcard/data-download-revocation.zip)).

Third Strike reads the public IRS files and tells a Georgia group three things: how many years are missing, the exact last day to file, and the steps to file. It is free and needs no account.

Built for the AWS Builder Center hackathon "Amplify Your Ideas" (Social good), with AWS Amplify Gen 3, Amplify managed Postgres and Amazon Bedrock, using the AWS Agent Toolkit.

![The result card for the made-up sample group](public/shots/carbon-card.jpg)

## What you can do

| Page | What it does |
|---|---|
| [Check a group](https://third-strike.amplify.app/check) | Search by name, school or EIN. Spelling mistakes are fine. |
| [A group's page](https://third-strike.amplify.app/org/sample) | Status, the date to file by, the years on record, the steps, a calendar reminder, and a printable page with a QR code. |
| [Could this be wrong?](https://third-strike.amplify.app/org/sample#second-opinion) | AI on Amazon Bedrock argues each side from numbered IRS facts and a referee explains the answer. Code checks every claim, and the measured rule has the last word. |
| [Check a whole list](https://third-strike.amplify.app/bring-your-list) | Upload a CSV or Excel file, or paste names. The file stays on your device. Download the results or print reminder letters. |
| [Learn](https://third-strike.amplify.app/learn) | The rules in plain words, how to sign in to the IRS site, a glossary and sources. |
| [Proof](https://third-strike.amplify.app/proof) | How well the rules predicted two past years, and a sealed list for a live pilot. |
| [Try to change the answer](https://third-strike.amplify.app/change-the-answer) | Five live attempts to change a group's answer: a hostile note to the AI, direct database writes, the public key, and the log. Each shows what was sent, what Postgres said back and which guard held. |
| [Developers](https://third-strike.amplify.app/developers) | A free API key in one click, a live console, an OpenAPI document and an MCP server for AI assistants. |
| [How it is built](https://third-strike.amplify.app/stack) | The architecture, each AWS service, and the cost. |

## How well it works

We ran the rules on the Georgia IRS files as they stood in November 2024 and November 2025, then checked the revocation list for what really happened ([Proof page](https://third-strike.amplify.app/proof), scripts in [`pipeline/analysis/`](pipeline/analysis/README.md)).

- **75%** of the Georgia groups later cancelled were flagged in advance (1,926 of 2,570, 2024 test; 73% in 2025). [`backtest_ab.py`](pipeline/analysis/backtest_ab.py) prints every figure here.
- **99.8%** of the flagged cancellations fell on the exact day predicted (3,582 of 3,590, both tests).
- **31%** of groups with two missing years filed in time and kept their status (612 of 2,000, 2024 test). The rest is the gap a reminder can close.

The outreach pilot list was fixed and sealed before any note was sent: [GitHub Release `pilot-cohort-2026-12-13`](https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13), SHA-256 `fbfd6d22f1bb0108fad48b1ec0eb8e3325a649cef74e9257a24c9af89a39ec89`, with a [Wayback capture](https://web.archive.org/web/20261213221139/https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13).

## The answer is held by the database

Each group gets one answer from a measured rule: file now, or check one thing first. In our test the rule chose better than the AI referee (12 of 23 picks filed in time, against 7 of 27 for the referee; [write-up](docs/debate-eval.md)), so the rule gives the answer and the AI explains it. A Postgres trigger works the rule out again from the group's IRS record and keeps out any stored verdict that differs, for every caller including the site itself ([migration](migrations/20261218134330_verdict_guard_and_attempt_log.sql)).

We measured the guard by switching it off on a test copy ([`scripts/roles-check.mjs`](scripts/roles-check.mjs), full output in [`docs/roles-check.md`](docs/roles-check.md)):

| What was tried | Tried | Got through |
|---|---:|---:|
| Wrong answers for 200 Georgia groups, guard on | 600 | 0 |
| The same wrong answers, guard switched off | 600 | 400 |
| Right answers, guard on (control) | 200 | 200 |
| A visitor with the publishable key: every table, every action | 63 | 0 |
| A signed-in user: sign-up, sign-in, made-up tokens | 5 | 0 |

With the trigger off, the 200 invented answers were still held by the column's value check. [Try five of these yourself on the live site](https://third-strike.amplify.app/change-the-answer); every try is written to a log that keeps its rows as written.

## How it is built

```mermaid
flowchart LR
  V[Visitor<br/>phone or computer] -->|HTTPS| H[AWS Amplify Hosting<br/>Next.js 16: pages, search,<br/>API, MCP, calendars]
  H -->|db-js, server only| P[(Amplify managed Postgres<br/>63,316 Georgia groups<br/>row level security on)]
  H -->|Converse API| B[Amazon Bedrock<br/>Nova 2 Lite sides<br/>Claude Haiku 5.5 referee]
  I[IRS public files<br/>master file, e-Postcard,<br/>revocation list] -->|pipeline/build_seed.py| P
  G[GitHub<br/>code, sealed releases] -->|aws amplifygen3 deploy| H
  A[AI assistant] -->|MCP over HTTP| H
```

| Piece | Role here |
|---|---|
| AWS Amplify Hosting (Gen 3) | Runs the Next.js site and every API route, with a preview copy for testing and a production copy for visitors. |
| Amplify managed Postgres | Holds every Georgia group with full-text and trigram search. Every table has row level security and no browser grants; the server is the only way in. A trigger holds each stored verdict to the measured rule. |
| Amazon Bedrock | The second opinion: Amazon Nova 2 Lite argues each side and Claude Haiku 5.5 referees, each forced to answer as JSON through a tool call. Code crosses out any claim that cites a missing fact, uses a number its fact lacks, or claims a late fine the IRS does not charge. About $0.002 a run, stored so repeat visits cost nothing. |
| GitHub Actions | `check` runs types, lint and every unit and rule test on each push. `keep-awake` reads the live database once a day, because the Amplify free plan pauses a backend after 7 quiet days. |
| Amplify integrations and secrets | The Bedrock integration gives the server a session limited to Bedrock. The visitor-hash salt is an Amplify secret. No AWS key is stored in code. |

**Built with the AWS Agent Toolkit.** Claude Code, as the coding agent, used the Toolkit's Amplify skill to set up the local stack, write the migrations, create the app, connect Bedrock, load the data and deploy both copies. [`docs/AMPLIFY-SKILL.md`](docs/AMPLIFY-SKILL.md) shows the skill call from the session log and maps each skill rule to the file it shaped. The step-by-step log is in [`docs/agent-log.md`](docs/agent-log.md), with command output in [`docs/agent-toolkit-proof/`](docs/agent-toolkit-proof/).

**Security.** Content security policy, HSTS and framing protection on every response ([`next.config.ts`](next.config.ts)). Daily limits use a salted hash of the address and the day, so no address is stored. API keys are stored as SHA-256 hashes. Pages for groups with missing years carry `noindex`.

## Run it yourself

You need Node 22, Docker and the AWS CLI with `aws amplifygen3`.

```bash
npm ci
aws amplifygen3 local init --type fullstack     # once
aws amplifygen3 local run                        # backend on :3001, site on :3000
for f in seed/georgia-*.sql; do aws amplifygen3 local backend seed --file "$f"; done
```

Then open http://localhost:3000/org/sample. `seed/georgia-1.sql` and `-2.sql` are a 4,654-group slice of the public IRS files, split in two because the local backend accepts a seed file of up to about 900 KB ([`pipeline/split_seed.py`](pipeline/split_seed.py)). [`pipeline/build_seed.py`](pipeline/build_seed.py) rebuilds the full Georgia seed from the IRS files it names. The second opinion needs Bedrock access in your AWS account; everything else runs locally.

To deploy your own copy: `aws amplifygen3 create`, then `aws amplifygen3 deploy` (preview), then `aws amplifygen3 backend seed --env preview --file <seed>` (the cloud seed takes a whole file in one transaction).

## Testing

| Command | What it checks |
|---|---|
| `npm run check` | Types, lint, and the unit tests below, in one go |
| `npm test` | 44 unit tests: dates and business days, card wording, fiscal tax years, the timeline, the AI claim checks, the rule in code against the rule in the migration, the CSV reader and column guessing |
| `node scripts/roles-check.mjs --local` | Who can change an answer: requests as a visitor, a signed-in user and the site's own connection, then the same writes with each guard switched off (local stack, rolled back) |
| `npm run test:rules` | The Python date rules (`pipeline/rules.py`) |
| `API_BASE=https://third-strike.amplify.app npm run test:api` | The public API and MCP server against a running site: every endpoint, headers, error shapes and all three MCP tools |
| `BASE_URL=https://third-strike.amplify.app npm run test:e2e` | Browser tests on desktop and a phone (installed Chrome): search (including Enter on a name with no clear match), the group card, keyboard info notes, the theme, the phone menu, a whole list, the developer console, a held try to change an answer, and no sideways scroll on any main page |

Leave out `API_BASE` or `BASE_URL` to test the local copy at http://localhost:3000.

**Try it by hand in two minutes:**

1. Open https://third-strike.amplify.app/org/sample. The made-up group shows 2 years missing and a date to file by.
2. Scroll to "Could this be wrong?" to see the two sides, the checked claims and the referee. If no run is stored yet, press **Get a second opinion**.
3. Open https://third-strike.amplify.app/bring-your-list and press **Run it** on "A messy real-world list".
4. Open https://third-strike.amplify.app/developers and press **Send request**.
5. Open https://third-strike.amplify.app/change-the-answer and press **Run all five**. Each try comes back with the database's own words and a Held stamp.

## Sources

- IRS, [Annual electronic filing requirement for small exempt organizations (Form 990-N)](https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard)
- IRS, [Automatic revocation of exemption](https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption)
- IRS, [Automatic revocation: how to have your tax-exempt status reinstated](https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated)
- IRS, [Revenue Procedure 2014-11](https://www.irs.gov/pub/irs-drop/rp-14-11.pdf) (reinstatement and backdating)
- IRS, [Exempt Organizations Business Master File Extract](https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf)
- IRS bulk data: [e-Postcard file](https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip) and [automatic revocation list](https://apps.irs.gov/pub/epostcard/data-download-revocation.zip)
- Urban Institute, [Revoked: A Snapshot of Organizations that Lost their Tax-Exempt Status](https://www.urban.org/research/publication/revoked-snapshot-organizations-lost-their-tax-exempt-status) (2011)
- Indiana Nonprofits Project, [IRS exempt status initiative](https://nonprofit.indiana.edu/doc/publications/ins.irsrevocation1.pdf)
- U.S. Census Bureau, American Community Survey 5-year, table B19013; NCES [Common Core of Data](https://nces.ed.gov/ccd/)

The full list, with every figure's method, is on the [Learn](https://third-strike.amplify.app/learn#sources) and [Proof](https://third-strike.amplify.app/proof) pages.

## Licence and credits

Code under the [MIT licence](LICENSE). The Epilogue typeface is under the SIL Open Font License. Photographs are public domain, from the Library of Congress and Wikimedia Commons ([credits](https://third-strike.amplify.app/about#credits)). Data: the public IRS files listed under Sources.

Third Strike explains public IRS rules. The IRS makes every decision. For advice about your own group, ask a tax professional or the IRS.
