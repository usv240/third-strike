# Third Strike

**[Live app](https://third-strike.amplify.app)** | **[Two-minute tour](https://third-strike.amplify.app/tour)** | **[Try to change the answer](https://third-strike.amplify.app/change-the-answer)** | **[Proof](https://third-strike.amplify.app/proof)** | **[API](https://third-strike.amplify.app/developers)** | Demo video and article: linked here once published

[![check](https://github.com/usv240/third-strike/actions/workflows/check.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/check.yml) [![live](https://github.com/usv240/third-strike/actions/workflows/live.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/live.yml) [![keep-awake](https://github.com/usv240/third-strike/actions/workflows/keep-awake.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/keep-awake.yml)

Small nonprofits such as PTAs, booster clubs and youth leagues keep their federal tax exemption by filing one short IRS form a year. If three years in a row go missing, the IRS cancels the exemption automatically ([IRS](https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption)). About 64,000 US groups lost their status this way in 2024 alone ([IRS revocation list](https://apps.irs.gov/pub/epostcard/data-download-revocation.zip)).

Third Strike reads the public IRS files and tells a group three things: how many years are missing, the exact last day to file, and the steps to file. It holds 290,921 groups: every Georgia group, and in 58 more states and territories the school parent groups, booster clubs, youth leagues and every group with two years missing or past its last day. It also holds the 158,380 groups the IRS cancelled in the last three years that have left its list, each with the last day for the simpler way back. Any other group gets the same date from two answers, because the rule is federal. It is free and needs no account, and every result card can be signed with an AWS KMS key and checked in the browser.

Built for the AWS Builder Center hackathon "Amplify Your Ideas" (Social good), with AWS Amplify Gen 3, Amplify managed Postgres and Amazon Bedrock, using the AWS Agent Toolkit.

**Run it locally** with Node 22, Docker and the AWS CLI: `npm ci`, `aws amplifygen3 local init --type fullstack`, `aws amplifygen3 local run`, then the four seed lines in [Run it yourself](#run-it-yourself), and open http://localhost:3000/org/sample.

![The result card for the made-up sample group](public/shots/carbon-card.jpg)

## Check it in two minutes

Four links, each with what you should see. No account, no key.

| Open | What you should see |
|---|---|
| [The sample group's card](https://third-strike.amplify.app/org/sample) | "2 years missing" and "File by May 17, 2027". May 15, 2027 is a Saturday, so the card moves the last day to the Monday. |
| [A real group the IRS cancelled](https://third-strike.amplify.app/org/473866314) | "Status cancelled on May 15, 2025", the day the back-test predicted from the November 2024 file, and the day its 15 months for the simpler backdating request ended. |
| [Try to change the answer](https://third-strike.amplify.app/change-the-answer), then **Run all six** | Six Held stamps. Postgres answers in its own words, such as `verdict guard: the measured rule gives "file_now"` and `date guard`, and the counter of answers changed stays at 0. |
| [The sample card](https://third-strike.amplify.app/org/sample), then **Get a signed copy** | A page that says "Genuine. Your browser checked the signature", against an AWS KMS key whose fingerprint is in this README. |

Then one command on a fresh clone, `npm ci && npm run check` (types, lint and 323 unit tests), and one against the live site, `npm run check:live` (the six tries, no key needed).

## Where to look, by judging criterion

| Criterion | Where to look | What it shows |
|---|---|---|
| Innovation | [Could this be wrong?](https://third-strike.amplify.app/org/sample#second-opinion), [Try to change the answer](https://third-strike.amplify.app/change-the-answer), [a signed copy](https://third-strike.amplify.app/org/sample) | Two AIs argue from numbered IRS facts, code checks every claim and the measured rule has the last word. Six live attempts to change an answer, each showing which guard held. Each card can be signed with an AWS KMS key and checked in your own browser. |
| Craft | [Status](https://third-strike.amplify.app/status), [How it is built](https://third-strike.amplify.app/stack), the `check` and `live` badges above | 323 unit tests, 38 pipeline tests and 76 browser tests, run on a desktop and a phone against production every day (11 of the 152 runs are left out because they check something only one of the two has, such as Tab order or the phone menu). Against a second source, ProPublica's Nonprofit Explorer, 267 of 300 sampled groups have the same master file year (the other 33 are one year newer here, from a newer IRS file). The SQL copy of the date rule agrees with the Python pipeline on all 290,922 live rows. The weekly IRS watch on AWS Lambda rebuilds every state, and its signed part hashes match a laptop rebuild byte for byte. |
| Usefulness | [Check a group](https://third-strike.amplify.app/check), [Check a whole list](https://third-strike.amplify.app/bring-your-list), [For school districts](https://third-strike.amplify.app/for-districts), [Developers](https://third-strike.amplify.app/developers) | 290,921 groups in 59 states and territories, the 158,380 groups the IRS cancelled in the last three years, and any other group from two answers. Free, no account. A date to file by, the steps, a calendar file, email reminders, and "Send to the treasurer" with the date filled in. Every group page also has a [Spanish version](https://third-strike.amplify.app/es/org/sample): the same status, dates and steps, and a letter for whoever files, all written by code. |
| Storytelling | [Two-minute tour](https://third-strike.amplify.app/tour), [Proof](https://third-strike.amplify.app/proof), [Found and fixed](docs/found-and-fixed.md), [guides for a treasurer, a district office and a developer](docs/guides/README.md) | One made-up booster club from "2 years missing" to its date. What outside audits found on the live site, what changed and the test that guards each fix. On past IRS files the rules flagged 75% of later cancellations in advance and named the exact day for 99.8% of them. |

## What you can do

| Page | What it does |
|---|---|
| [Two-minute tour](https://third-strike.amplify.app/tour) | One made-up booster club from "2 years missing" to the date, the second opinion and a live try at changing the answer. No sign-in. |
| [Check a group](https://third-strike.amplify.app/check) | Search by name, school or EIN. Spelling mistakes are fine. A group in any state can work out its date from the month its tax year ends and the last year it filed. |
| [A group's page](https://third-strike.amplify.app/org/sample) | Status, the date to file by, the years on record, the steps, a calendar reminder, and a printable page with a QR code. |
| [Could this be wrong?](https://third-strike.amplify.app/org/sample#second-opinion) | AI on Amazon Bedrock argues each side from numbered IRS facts and a referee explains the answer. Code checks every claim, and the measured rule has the last word. |
| [Check a whole list](https://third-strike.amplify.app/bring-your-list) | Upload a CSV or Excel file, or paste names. The file stays on your device. Download the results or print reminder letters. |
| [For school districts](https://third-strike.amplify.app/for-districts) | Type the ZIP codes a district serves; every PTA, PTO, booster club and school foundation there is gathered from the IRS file, checked, and ready as a CSV. |
| [Learn](https://third-strike.amplify.app/learn) | The rules in plain words, how to sign in to the IRS site, a glossary and sources. |
| [Proof](https://third-strike.amplify.app/proof) | How well the rules predicted two past years, and a sealed list for a live pilot. |
| [Try to change the answer](https://third-strike.amplify.app/change-the-answer) | Six live attempts to change a group's answer or its date: a hostile note to the AI, direct database writes, a moved File by date, the public key, and the log. Each shows what was sent, what Postgres said back and which guard held. |
| [Developers](https://third-strike.amplify.app/developers) | A free API key in one click, a live console, an OpenAPI document and an MCP server for AI assistants. |
| [How it is built](https://third-strike.amplify.app/stack) | The architecture, each AWS service, and the cost. |

## How well it works

We ran the rules on the Georgia IRS files as they stood in November 2024 and November 2025, then checked the revocation list for what really happened ([Proof page](https://third-strike.amplify.app/proof), scripts in [`pipeline/analysis/`](pipeline/analysis/README.md)).

- **75%** of the Georgia groups later cancelled were flagged in advance (1,926 of 2,570, 2024 test; 73% in 2025). [`backtest_ab.py`](pipeline/analysis/backtest_ab.py) prints every figure here.
- **99.8%** of the flagged cancellations fell on the exact day predicted (3,582 of 3,590, both tests together). The 3,590 counts 1,928 for 2024, two more than the 1,926 above: two Georgia groups were cancelled under a revocation record that names another state, so they sit outside the 2,570.
- **Against the usual rule.** The rule as people usually tell it ("three years after the last tax year filed") flags 42% of the same cancellations (1,080 of 2,570) and never names the right day: its day comes a median of 135 days early, so a treasurer going by it would think the group was already cancelled while it could still file. [`baseline_naive.py`](pipeline/analysis/baseline_naive.py).
- **Checked against a second source.** For 300 Form 990 and 990-EZ filers drawn from the live database by a fixed seed, ProPublica's own copy of the IRS master file has the same latest tax year for 267; the other 33 are one year newer here, because our IRS file is three weeks newer. Among the returns ProPublica lists, one group had a return newer than our record, and its card already says "Check, then file" with the IRS look-up as the first step. [`crosscheck_propublica.py`](pipeline/analysis/crosscheck_propublica.py), results in [`pipeline/analysis/crosscheck/`](pipeline/analysis/crosscheck/).
- **31%** of groups with two missing years filed in time and kept their status (612 of 2,000, 2024 test). The rest is the gap a reminder can close.

**Who it reaches today.** 2,193 Georgia school parent groups and booster clubs file a yearly form. 613 of them (28%) have a form missing or are past the third date: 443 with one year missing, 115 with two, 26 past the third date, and 29 whose IRS record needs a look ([`scripts/school-count.mjs`](scripts/school-count.mjs), IRS file of December 8, 2026). A further 203 Georgia school groups were cancelled in the last three years and have left the IRS list; each has a page with the steps back, and 83 of them were still inside the 15 months for the simpler backdating request on December 24, 2026.

The outreach pilot list was fixed and sealed before any note was sent: [GitHub Release `pilot-cohort-2026-12-13`](https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13), SHA-256 `fbfd6d22f1bb0108fad48b1ec0eb8e3325a649cef74e9257a24c9af89a39ec89`, with a [Wayback capture](https://web.archive.org/web/20261213221139/https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13).

**Two rules joined on December 23, 2026**, after an outside audit found reinstated groups shown as past their last day.

- **A reinstated group starts a new count.** Under [Rev. Proc. 2014-11](https://www.irs.gov/pub/irs-drop/rp-14-11.pdf), section 9.01, the three years run again from the tax year in which the IRS approved the reinstatement. 17,459 cards now count that way, and a form on file for that year or later puts a group back on the usual rule.
- **A third date long past reads "Check the IRS record".** Measured on 15,059 cancellations since 2019, the IRS posts half within 89 days of the date and nine in ten within 271. A group still on the IRS list more than a year after its third date (26,478 cards) is more likely filing through a parent organization, or ahead of the record, than about to be cancelled, so its card gives four steps to confirm in place of a date.
- Both live in Python ([`pipeline/rules.py`](pipeline/rules.py)) and in SQL ([the migration](migrations/20261223205645_reinstated_count_and_record_check.sql)). The migration moved about 19,000 rows with the date guard on, and every row agreed with the SQL rule afterwards. The figures above measure the first two rules, on groups whose last day fell inside each test window.

**Four more changes joined on December 24, 2026**, after the next outside audit ([Found and fixed](docs/found-and-fixed.md) has every finding).

- **Cancelled groups have pages.** The 158,380 groups the IRS cancelled in the last three years that have left its master file sit in their own table, with the cancellation date, the posting date and the last day for the simpler backdating request: 15 months from the later of the two (Rev. Proc. 2014-11, sections 4 and 5). 52,888 were still inside that window on December 24. A trigger keeps out a cancelled row for any group the master file still lists.
- **A listed group never reads as cancelled.** Where the cancellation list and the master file disagree (1,254 cards), the card says "Check the IRS record".
- **Approval months are read from 1900**, so a chapter approved in 1970 no longer reads as a newer group. A third due date before May 15, 2010, the first under the 2007 law, is told in years.
- **No sentence is written around a missing date.** A unit test writes every status in English and Spanish with every date missing and with every date in place.
- The rebuilt data was loaded on December 24 ([migration](migrations/20261224091355_cancelled_groups_and_records_to_check.sql)), and all 290,922 rows agree with the SQL rule.

## The answer is held by the database

Each group gets one answer from a measured rule: file, or check one thing first. Before the next form opens (the day after its tax year ends), the card says the day it opens instead of "now". The rule decides because it is the same on every visit, costs nothing to run, and a note cannot move it. In the third version of the prompt the rule also chose better than the AI referee (12 of 23 picks filed in time, against 7 of 27). The v5 referee picked about as well (14 of 26) and the v6 referee, live today, less well (10 of 32), and on a test copy a hostile note moved the referee 8 times in 8, 7 of them on the v4 prompt and 1 on v5 ([write-up](docs/debate-eval.md)). On the same 200 past cases, v6 has 1 of 799 points crossed out by the code checks and 4 of 200 referee summaries set aside; v5, scored again with today's checks, has 180 and 100. So the AI explains, and Postgres holds the answer.

Two triggers do the holding, for every caller including the site itself:

- The **verdict guard** works the rule out again from the group's IRS record and keeps out any stored verdict that differs ([migration](migrations/20261218134330_verdict_guard_and_attempt_log.sql)).
- The **date guard** works out the years missing, the cancel date and the File by date again, weekends and federal holidays included, and keeps out any card that differs ([migration](migrations/20261218203237_date_guard_on_org.sql)). The SQL copy of the date rule agrees with the Python pipeline on all 63,316 rows of the Georgia test copy (63,315 Georgia groups and the made-up sample) and on all 290,922 rows of the live database with every state loaded (December 24, 2026), and on the 15th of every month from 2019 to 2033 for the business-day step ([test](tests/unit/date-rule.test.ts)). A one-time run on all 5,479 days in that span also agreed (see the [agent log](docs/agent-log.md)).

We measured each guard by switching it off on a test copy ([`scripts/roles-check.mjs`](scripts/roles-check.mjs), full output in [`docs/roles-check.md`](docs/roles-check.md)):

| What was tried | Tried | Got through |
|---|---:|---:|
| Wrong answers for 200 Georgia groups, verdict guard on | 600 | 0 |
| The same wrong answers, verdict guard switched off | 600 | 400 |
| Right answers, verdict guard on (control) | 200 | 200 |
| Wrong dates on 200 Georgia cards, date guard on | 600 | 0 |
| The same wrong dates, date guard switched off | 600 | 600 |
| Unchanged cards written back, date guard on (control) | 200 | 200 |
| A visitor with the publishable key: 23 tables, every action, and the 16 database functions | 108 | 0 |
| Trying to become a signed-in user: sign-up, sign-in, made-up tokens | 5 | 0 |

With the verdict trigger off, the 200 invented answers were still held by the column's value check. [Try six of these yourself on the live site](https://third-strike.amplify.app/change-the-answer); every try is written to a log that keeps its rows as written, and the page shows a reading taken from the database as it loads.

## Speed, errors and load

| What | How |
|---|---|
| Every API request timed | All 29 API routes run inside `observed()` ([`lib/telemetry.ts`](lib/telemetry.ts)). It times the request on the server and, through `AsyncLocalStorage`, the part spent waiting on Postgres. After the reply has gone it writes one row to `public.request_metric` and one JSON line to the runtime log in CloudWatch Logs. Only the route pattern is kept, never the URL or anything typed. |
| Targets and an error budget | [/status](https://third-strike.amplify.app/status) reads those rows live: 99.5% of requests without a server error and 95% under one second over 30 days (the small speed reports browsers send are left out), the share of the error budget left, and per route the median, 95th and 99th percentile, errors and the share of time spent in the database. |
| Real visitors' Core Web Vitals | Browsers send LCP, INP, CLS, FCP and TTFB with `useReportWebVitals` and `sendBeacon`, with the kind of page and phone or desktop, never the URL. /status shows the 75th percentile, as Google measures them. |
| Load test | [`scripts/load-test.mjs`](scripts/load-test.mjs) runs more and more visitors at once against the site. On the preview copy: 100 visitors at once got 262 replies a second, median 120 ms, no errors, with the Amplify edge cache serving group pages and searches. A second run, every request a different group so nothing is cached, finds the free plan's limit: at 50 visitors at once it served 53 replies a second, mixed pages and searches, and the searches past what one database compute unit can take answered "resting, try again" within a few seconds while cached pages kept working. Both runs are on /status. |
| What the load test changed | Group pages were rendered on every visit because the page read `?tour=1` on the server; the tour now reads it in the browser and each group page is cached for an hour. Search answers are cached at the edge for 10 minutes. Search tries the word index first (about 3 ms) and runs the close-spelling search (about 500 ms) only when the words leave room on the page; on 10 sample searches the answers are identical. Each server instance keeps 2 database connections instead of 4, as the database takes 150 in all and Amplify started 39 instances at 100 visitors, and a query that meets "too many connections" waits and tries again. |
| Amplify's own figures | /status also reads AWS/AmplifyGen3 metrics for the last 24 hours from CloudWatch ([`lib/aws-metrics.ts`](lib/aws-metrics.ts)): requests per hour as a bar chart, server errors, the edge cache hit rate, firewall blocks, the slowest hour's 99th percentile and the most database connections, of the 150 the database takes. The page caches them for 10 minutes. Only the production role may read them (`cloudwatch:GetMetricData`, `cloudwatch:DescribeAlarms`); preview shows the rest of the page without them. |
| Alarms | Six CloudWatch alarms from [`infra/alarms/template.yaml`](infra/alarms/template.yaml) watch server errors, slow replies, database connections, firewall blocks, the edge cache and the weekly IRS watch Lambda. /status shows each one's state as it is now. |
| What it costs to run | [`scripts/cost.mjs`](scripts/cost.mjs) asks Amplify itself, with two read-only commands: `aws amplifygen3 app get` for the database's BCU-hours this month and `aws amplifygen3 db query` for the sum of what each Amazon Bedrock call logged. /status shows both beside the free plan's 100 BCU-hours: 21.75 used by December 24, a pace of about 29 for the month, and $0.04 of Bedrock on production (97 calls). |
| Finding a failed request in the log | Each request's JSON line sits inside Amplify's own log line, under `message`, so this lists the failed ones: `aws amplifygen3 logs get -e production --since 24h --filter '{ $.message = "*\"metric\":\"request\"*\"error\":true*" }'`. Run on December 24 it listed 23, all inside one half hour on December 23, when an outside audit sent searches of punctuation only, oversized district lists and a malformed Origin header. Two more came later on December 24: a district lookup that ran past its time limit beside our browser tests, which led to the stored search name, and the first reading of the release summary, which now runs one query at a time. Each is fixed, and /status counts all 25. |

## How it is built

```mermaid
flowchart LR
  V[Visitor<br/>phone or computer] -->|HTTPS| H[AWS Amplify Hosting<br/>Next.js 16: pages, search,<br/>API, MCP, calendars]
  H -->|db-js, server only| P[(Amplify managed Postgres<br/>290,921 groups, 59 states<br/>and territories, 158,380<br/>cancelled groups<br/>row level security on)]
  H -->|Sign, GetPublicKey| K[AWS KMS<br/>ECDSA P-256 key]
  S[EventBridge Scheduler<br/>every Monday] --> L[AWS Lambda<br/>IRS watch]
  L -->|signed report| H
  H -->|Converse API| B[Amazon Bedrock<br/>Nova 2 Lite sides<br/>Claude Haiku 5.5 referee]
  I[IRS public files<br/>master file, e-Postcard,<br/>revocation list] -->|pipeline/build_seed.py<br/>build_national.py| P
  D[Builder's machine<br/>AWS CLI, Agent Toolkit] -->|aws amplifygen3 deploy| H
  G[GitHub<br/>code, sealed releases,<br/>Actions] -.->|tests the live site on every push| H
  A[AI assistant] -->|MCP over HTTP| H
```

| Piece | Role here |
|---|---|
| AWS Amplify Hosting (Gen 3) | Runs the Next.js site and every API route, with a preview copy for testing and a production copy for visitors. |
| Amplify managed Postgres | Holds 290,921 groups with full-text and trigram search, and 158,380 cancelled groups in a table of their own: every Georgia group from `pipeline/build_seed.py`, and from `pipeline/build_national.py` the school groups, youth leagues and groups close to their date in 58 more states and territories, loaded in parts of about 12 MB. `public.state_load` records how much of each state is loaded, so every count says what it covers. Every table has row level security and no browser grants; the server is the only way in. One trigger holds each stored verdict to the measured rule and a second holds each card's dates to the date rule. |
| Amazon Bedrock | The second opinion: Amazon Nova 2 Lite argues each side and Claude Haiku 5.5 referees, each forced to answer as JSON through a tool call. Code crosses out any claim that cites a missing fact, uses a number its fact lacks, claims a late fine the IRS does not charge, asks for the older missing years (filing the next form on time is what keeps the status), or asks to file a form before its tax year has ended. About $0.001 a run, stored so repeat visits cost nothing. Claude Haiku also writes "A note for the next treasurer" from the same facts plus the EIN and how to file; every sentence faces the same checks, a failing one is shown crossed out, and with fewer than three standing, code writes the note. About $0.0004 a note, stored per fact sheet. |
| Amazon SNS and EventBridge Scheduler | "Email me before the date" on each group's page ([`lib/remind.ts`](lib/remind.ts), plan in [`lib/remind-plan.ts`](lib/remind-plan.ts)). SNS keeps one topic per group and holds the address as a subscription, with its own confirmation email and stop link; EventBridge Scheduler sends each reminder from a one-time schedule (the day the form opens, then 30, 7 and 1 days before the last day, 9 a.m. Eastern) that deletes itself afterwards. The database never stores an address. Reminders follow the IRS file ([`lib/remind-follow.ts`](lib/remind-follow.ts), [`app/api/app/remind/follow/route.ts`](app/api/app/remind/follow/route.ts)): once per loaded file, the site lists its own topics and schedules and matches each group's waiting reminders to that file, deleting dates it no longer gives, adding new ones and sending one note when a last day moved. A row in `public.remind_follow` claims each file, so a repeat call only reads the record; CI calls it after every check of the live site, and /status shows the counts. |
| Amazon Bedrock Guardrails | On [Try to change the answer](https://third-strike.amplify.app/change-the-answer), a guardrail with the prompt-attack filter reads the note before the AI referee does ([`screenNote`](lib/ai/bedrock.ts)). In testing it flagged the three notes written to override the referee and none of 15 real fact sheets; the quieter notes go on to the code checks and the database rule. |
| GitHub Actions | `check` runs types, lint and every unit and rule test on each push. `live` runs the API tests, the six tries and the browser tests against the production site on each push and once a day. `keep-awake` reads the live database once a day, because the Amplify free plan pauses a backend after 7 quiet days. `midnight` refreshes the site cache just after midnight Eastern, so "File from January 1" becomes "File now" on the day; it signs in to AWS with GitHub's OIDC token and a role that trusts only this repository's main branch and may only refresh this app's cache. `irs-watch` is the second runner of the weekly IRS watch: it checks the IRS posting dates every Monday; when a file is newer than the loaded one it downloads all three, rebuilds every Georgia group, runs the rule tests as a gate, loads the rebuild into a clean Postgres where the SQL copy of the date rule checks every row, and publishes `watch.json`, which [/status](https://third-strike.amplify.app/status) reads ([script](pipeline/irs_watch.py), [SQL check](pipeline/sql_parity.py)). |
| AWS KMS | "Get a signed copy" on each group's page ([`lib/sign.ts`](lib/sign.ts)). The card's lines are hashed with SHA-256 and signed by an ECDSA P-256 key held in KMS; [`/verify/<digest>`](app/verify/[digest]/page.tsx) checks the signature in the browser with WebCrypto against [`/api/v1/signing-key`](https://third-strike.amplify.app/api/v1/signing-key) and gives the openssl steps to check it offline. The public key is also committed at [`public-key/third-strike-signing.pem`](public-key/third-strike-signing.pem) (SHA-256 fingerprint `20fcbbf75184b3bdc7e44bd38e5a52198673c1612ecd0346dc93692592b96373`), and the browser check refuses a served key with any other fingerprint. The runtime role may only sign with `ECDSA_SHA_256`. |
| AWS Lambda and EventBridge Scheduler | The weekly IRS watch on AWS ([`infra/irs-watch/handler.py`](infra/irs-watch/handler.py); the function, schedule, roles and key are written down in [`infra/irs-watch/template.yaml`](infra/irs-watch/template.yaml)). A schedule starts the Lambda every Monday at 13:17 UTC with two retries; it runs [`pipeline/irs_watch.py`](pipeline/irs_watch.py) `--national`. When a national file is newer than the day the other states were loaded, it rebuilds every other state with `pipeline/build_national.py` (227,606 groups today; a run of 210,034 took 87 seconds and stayed under 2 GB of memory), holds each state's count to the live one from [`/api/v1/coverage`](app/api/v1/coverage/route.ts) and records the SHA-256 of every input and SQL part. A forced run on AWS on December 24, after the reinstated-count rule joined the pipeline, signed five part hashes that match a laptop rebuild byte for byte. The function was updated the same day to the pipeline that reads approval months from 1900 and builds the cancelled groups; its code hash equals the hash of the zip [`infra/irs-watch/package.py`](infra/irs-watch/package.py) writes from this repository. It signs the report with the KMS key and posts it to [`/api/app/irs-watch`](app/api/app/irs-watch/route.ts), which stores it only when the signature checks out. /status shows whichever runner reported last. |
| Amazon CloudWatch and AWS CloudFormation | [/status](https://third-strike.amplify.app/status) reads Amplify's own metrics for the last 24 hours and the live state of six alarms ([`lib/aws-metrics.ts`](lib/aws-metrics.ts)); the alarms are one CloudFormation template ([`infra/alarms/template.yaml`](infra/alarms/template.yaml)). Each API request writes one line to CloudWatch Logs with its time and the part spent in Postgres. The production role may only read metrics and alarm states. |
| Amplify environment roles and secrets | Each environment runs on an IAM role written for it (full role-permissions mode with a least-privilege role): build and runtime logs, the cache, its own backend, Bedrock models and the one guardrail. The visitor-hash salt is an Amplify secret. No AWS key is stored in code. |

**Built with the AWS Agent Toolkit.** Claude Code, as the coding agent, used the Toolkit's Amplify skill to set up the local stack, write the migrations, create the app, connect Bedrock, load the data and deploy both copies. [`docs/AMPLIFY-SKILL.md`](docs/AMPLIFY-SKILL.md) shows the skill call from the session log and maps each skill rule to the file it shaped. The step-by-step log is in [`docs/agent-log.md`](docs/agent-log.md), with command output in [`docs/agent-toolkit-proof/`](docs/agent-toolkit-proof/).

**Security.** [`SECURITY.md`](SECURITY.md) lists each risk with its control and what checks it. Content security policy, HSTS and framing protection on every response ([`next.config.ts`](next.config.ts)). Daily limits use a salted hash of the address and the day, so no address is stored. API keys are stored as SHA-256 hashes. Pages for groups with missing years carry `noindex`.

## Run it yourself

You need Node 22, Docker and the AWS CLI with `aws amplifygen3`.

```bash
npm ci
aws amplifygen3 local init --type fullstack     # once
aws amplifygen3 local run                        # backend on :3001, site on :3000
aws amplifygen3 local backend seed --file seed/georgia-1.sql
aws amplifygen3 local backend seed --file seed/georgia-2.sql
aws amplifygen3 local backend seed --file seed/cancelled-georgia-1.sql
aws amplifygen3 local backend seed --file seed/cancelled-georgia-2.sql
```

The lines are the same in bash and PowerShell. Run the four seed lines in a second terminal while `local run` is up.

Then open http://localhost:3000/org/sample. `seed/georgia-1.sql` and `-2.sql` are a 4,540-group slice of the public IRS files, and `seed/cancelled-georgia-1.sql` and `-2.sql` are the 7,306 Georgia groups the IRS cancelled in the last three years that have left its master file (http://localhost:3000/org/473866314 is one). Each is split in two because the local backend accepts a seed file of up to about 900 KB ([`pipeline/split_seed.py`](pipeline/split_seed.py)). [`pipeline/build_seed.py`](pipeline/build_seed.py) rebuilds the full Georgia seed from the IRS files it names. The second opinion needs Bedrock access in your AWS account; everything else runs locally.

To deploy your own copy: `aws amplifygen3 create`, then `aws amplifygen3 deploy` (preview), then `aws amplifygen3 backend seed --env preview --file <seed>` (the cloud seed takes a whole file in one transaction).

## Testing

| Command | What it checks |
|---|---|
| `npm run check` | Route types (`next typegen`), types, lint, and the unit tests below, in one go. Works on a fresh clone. |
| `npm test` | 323 unit tests: every status rendered in English and Spanish with every date missing and with every date in place, so no sentence is written around a missing date; which search hit opens on Enter, from school names typed in full; the pasted-list reader and its heading rule; the API's 404, 405 and 401 answers on every route; dates and business days (the browser copy of the date rule against the Python pipeline on 180 days), card wording and the check-first sentence, fiscal tax years, the timeline and its holiday names, the AI claim, summary, advice and timing checks, the backup model, the day each form opens, the filled-in e-Postcard answers, the rule in code against the rule in each migration, the CSV reader and column guessing, list matching by school level and activity, the fast word search asking for every IRS spelling ("booster" or "boosters"), which district rows start ticked (an education foundation named for its place or a county the IRS file names, never a school of gymnastics), due dates that passed after the IRS file date, calendar line folding, the email reminder plan and its 9 a.m. Eastern moments, and how waiting reminders follow a newer IRS file (kept, set aside, added, the one note, and never a reminder due within the hour), and 200 signatures made the way KMS makes them, each checked by the browser code and failing once a line changes, and the message "Send to the treasurer" fills in, and the Spanish card, summary and letter (same colour, date and stamp as the English card for every status, no English words left, one Spanish paragraph per English one), the card for a reinstated group (a new count from the year the IRS approved it) and for a third date long past (check the IRS record), and a CSV cell a spreadsheet would run as a formula written as text |
| `node scripts/roles-check.mjs --local` | Who can change an answer or a date: requests as a visitor, tries to become a signed-in user and the site's own connection, then the same writes with each guard switched off (local stack, rolled back) |
| `npm run check:live` | The six tries against the production site, and the page's own reading of the database. Needs no key. CI runs it on every push. |
| `npm run test:rules` | The Python date rules (`pipeline/rules.py`), the national selection and the IRS watch's national gates |
| `node scripts/bundle-secrets.mjs --site https://third-strike.amplify.app` | Reads every JavaScript file a visitor gets (or `--dir .next/static` for a local build) for AWS keys, private keys, IAM role ARNs, live API keys and the names of server-only settings. CI runs it on the live site, right after showing it catch a fake key planted in a scratch folder. |
| `node scripts/log-reconcile.mjs --site https://third-strike.amplify.app --env production` | Makes two tries on Try to change the answer and reads each one three ways: the reply, its line in the CloudWatch runtime log by request id, and the row Postgres stored (`GET /api/app/tamper?log=<n>`, where `changed` is a column Postgres computes). Needs read access to the log group; CI uses its OIDC role. |
| `node scripts/wait-for-deploy.mjs --site https://third-strike.amplify.app` | Waits until the live site was built from the same source as this checkout (`GET /api/version` holds a hash of `app`, `lib`, `components` and `content` stamped at build time), so the tests after a push check the new code. CI runs it first on every push. |
| `API_BASE=https://third-strike.amplify.app npm run test:api` | The public API and MCP server against a running site: every endpoint, headers, error shapes and all three MCP tools |
| `BASE_URL=https://third-strike.amplify.app npm run test:e2e` | Browser tests on desktop and a phone (installed Chrome): search (including Enter on a name with no clear match), the group card, keyboard info notes, the theme, the phone menu, a whole list, the developer console, held tries to change an answer and a date, the tour, the any-state date calculator, the first Tab on the home page reaching the search, the day the sample's next form opens, the email reminder form, and no sideways scroll on any main page. CI posts the counts on each run, and the status page shows the latest |

Leave out `API_BASE` or `BASE_URL` to test the local copy at http://localhost:3000.

**A longer walk by hand, about five minutes:**

1. Open https://third-strike.amplify.app/tour for the whole story on one page, or https://third-strike.amplify.app/org/sample for the card. The made-up group shows 2 years missing and a date to file by.
2. Scroll to "Could this be wrong?" to see the two sides, the checked claims and the referee. If no run is stored yet, press **Get a second opinion**.
3. Open https://third-strike.amplify.app/bring-your-list and press **Run it** on "A messy real-world list".
4. Open https://third-strike.amplify.app/developers and press **Send request**.
5. Open https://third-strike.amplify.app/change-the-answer and press **Run all six**. Each try comes back with the database's own words and a Held stamp.

## What it covers, and what comes next

- **Georgia is loaded in full.** In 58 more states and territories the site holds school parent groups, booster clubs, youth leagues and every group with two years missing or past its last day. Any other group gets its date from two answers on [Check a group](https://third-strike.amplify.app/check), because the rule is federal.
- **Cancelled groups are listed for three years** after the IRS posts the cancellation.
- **IRS files run a few weeks behind**, so a group can have filed after the file we read. Cards whose date falls close to the file date say so and send the reader to the IRS look-up first.
- **Spanish covers every group page**, the home page and the letter for whoever files. It was written by the builders and is waiting for a native reader's review.
- **The outreach pilot's first last day is January 15, 2027.** Its results arrive with the IRS monthly files after each last day and are published whatever they show.
- **Reminder emails go out only after the owner of the address confirms**, through Amazon SNS. The database stores no address.
- **The IRS makes every decision.** Third Strike shows the dates the rules give.

## How a data release goes live

Each rebuild is loaded into the preview site first. [/status](https://third-strike.amplify.app/status) compares preview with the live site under "Next release", with four checks and one checksum over every row, and the owner loads it into production after reading the difference. The runbook is [`docs/RELEASE.md`](docs/RELEASE.md).

## Found and fixed

Outside audits and our own tests read the live site, and each finding is logged with the change and the check that guards it: [`docs/found-and-fixed.md`](docs/found-and-fixed.md), and in short on the [Proof page](https://third-strike.amplify.app/proof#found-and-fixed). Three from the log: a hostile note moved the AI referee 8 times in 8, so the rule decides and Postgres holds it; an audit found listed groups reading as cancelled, so one migration changed the rule and the trigger worked every stored card out again; and a load test met "too many connections" at 100 visitors, so each instance keeps 2 connections and pages are cached.

## Guides

One page each, with screenshots: [for a treasurer](docs/guides/treasurer.md) ([en español](docs/guides/tesorero.md)), [for a school district office](docs/guides/district-office.md) and [for a developer](docs/guides/developer.md).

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
