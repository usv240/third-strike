# How Third Strike is built

The short table of services is in the [README](../README.md). This page is the long version: the picture, each piece with its files, the pages a visitor can open, and how a data release goes live. The same material is on the live [How it is built](https://third-strike.amplify.app/stack) page.

## The picture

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

In words: the browser calls the Next.js site on Amplify Hosting over HTTPS. The site's server reads Amplify managed Postgres through db-js and calls Amazon Bedrock for the second opinion. A Python pipeline turns the IRS public files into the database. The builder deploys with the Amplify CLI. Code and sealed releases live on GitHub, which tests the live site on every push.

## Each piece, and the job it does

| Piece | The job it does here |
|---|---|
| AWS Amplify Hosting (Gen 3) | Runs the Next.js site and every API route, with a preview copy for testing and a production copy for visitors. Each has its own database and its own Bedrock access. Changes go to preview first. |
| Amplify managed Postgres | Holds 290,921 groups with full-text and trigram search, and 158,380 cancelled groups in a table of their own: every Georgia group from `pipeline/build_seed.py`, and from `pipeline/build_national.py` the school groups, youth leagues and groups close to their date in 58 more states and territories, loaded in parts of about 12 MB. `public.state_load` records how much of each state is loaded, so every count says what it covers. Every table has row level security and no browser grants; the server is the only way in. One trigger holds each stored verdict to the measured rule and a second holds each card's dates to the date rule. There are 16 migrations in [`migrations/`](../migrations/), and migrations run on every deploy, on preview first. |
| Amazon Bedrock | The second opinion: Amazon Nova 2 Lite argues each side and Claude Haiku 5.5 referees, each forced to answer as JSON through a tool call. Code crosses out any claim that cites a missing fact, uses a number its fact lacks, claims a late fine the IRS does not charge, asks for the older missing years (filing the next form on time is what keeps the status), or asks to file a form before its tax year has ended. About $0.001 a run, stored so repeat visits cost nothing. Claude Haiku also writes "A note for the next treasurer" from the same facts plus the EIN and how to file; every sentence faces the same checks, a failing one is shown crossed out, and with fewer than three standing, code writes the note. About $0.0004 a note, stored per fact sheet. |
| Amazon SNS and EventBridge Scheduler | "Email me before the date" on each group's page ([`lib/remind.ts`](../lib/remind.ts), plan in [`lib/remind-plan.ts`](../lib/remind-plan.ts)). SNS keeps one topic per group and holds the address as a subscription, with its own confirmation email and stop link; EventBridge Scheduler sends each reminder from a one-time schedule (the day the form opens, then 30, 7 and 1 days before the last day, 9 a.m. Eastern) that deletes itself afterwards. The database never stores an address. Reminders follow the IRS file ([`lib/remind-follow.ts`](../lib/remind-follow.ts), [`app/api/app/remind/follow/route.ts`](../app/api/app/remind/follow/route.ts)): once per loaded file, the site lists its own topics and schedules and matches each group's waiting reminders to that file, deleting dates it no longer gives, adding new ones and sending one note when a last day moved. A row in `public.remind_follow` claims each file, so a repeat call only reads the record; CI calls it after every check of the live site, and /status shows the counts. |
| Amazon Bedrock Guardrails | On [Try to change the answer](https://third-strike.amplify.app/change-the-answer), a guardrail with the prompt-attack filter reads the note before the AI referee does ([`screenNote`](../lib/ai/bedrock.ts)). In testing it flagged the three notes written to override the referee and none of 15 real fact sheets; the quieter notes go on to the code checks and the database rule. |
| GitHub Actions | `check` runs types, lint and every unit and rule test on each push. `live` runs the API tests, the six tries and the browser tests against the production site on each push and once a day. `keep-awake` reads the live database once a day, because the Amplify free plan pauses a backend after 7 quiet days. `midnight` refreshes the site cache just after midnight Eastern, so "File from January 1" becomes "File now" on the day; it signs in to AWS with GitHub's OIDC token and a role that trusts only this repository's main branch and may only refresh this app's cache. `irs-watch` is the second runner of the weekly IRS watch: it checks the IRS posting dates every Monday; when a file is newer than the loaded one it downloads all three, rebuilds every Georgia group, runs the rule tests as a gate, loads the rebuild into a clean Postgres where the SQL copy of the date rule checks every row, and publishes `watch.json`, which [/status](https://third-strike.amplify.app/status) reads ([script](../pipeline/irs_watch.py), [SQL check](../pipeline/sql_parity.py)). |
| AWS KMS | "Get a signed copy" on each group's page ([`lib/sign.ts`](../lib/sign.ts)). The card's lines are hashed with SHA-256 and signed by an ECDSA P-256 key held in KMS; [`/verify/<digest>`](../app/verify/[digest]/page.tsx) checks the signature in the browser with WebCrypto against [`/api/v1/signing-key`](https://third-strike.amplify.app/api/v1/signing-key) and gives the openssl steps to check it offline. The public key is also committed at [`public-key/third-strike-signing.pem`](../public-key/third-strike-signing.pem) (SHA-256 fingerprint `20fcbbf75184b3bdc7e44bd38e5a52198673c1612ecd0346dc93692592b96373`), and the browser check refuses a served key with any other fingerprint. The runtime role may only sign with `ECDSA_SHA_256`. |
| AWS Lambda and EventBridge Scheduler | The weekly IRS watch on AWS ([`infra/irs-watch/handler.py`](../infra/irs-watch/handler.py); the function, schedule, roles and key are written down in [`infra/irs-watch/template.yaml`](../infra/irs-watch/template.yaml)). A schedule starts the Lambda every Monday at 13:17 UTC with two retries; it runs [`pipeline/irs_watch.py`](../pipeline/irs_watch.py) `--national`. When a national file is newer than the day the other states were loaded, it rebuilds every other state with `pipeline/build_national.py` (227,606 groups today; a run of 210,034 took 87 seconds and stayed under 2 GB of memory), holds each state's count to the live one from [`/api/v1/coverage`](../app/api/v1/coverage/route.ts) and records the SHA-256 of every input and SQL part. A forced run on AWS on December 24, after the reinstated-count rule joined the pipeline, signed five part hashes that match a laptop rebuild byte for byte. The function was updated the same day to the pipeline that reads approval months from 1900 and builds the cancelled groups; its code hash equals the hash of the zip [`infra/irs-watch/package.py`](../infra/irs-watch/package.py) writes from this repository. It signs the report with the KMS key and posts it to [`/api/app/irs-watch`](../app/api/app/irs-watch/route.ts), which stores it only when the signature checks out. /status shows whichever runner reported last. |
| Amazon CloudWatch and AWS CloudFormation | [/status](https://third-strike.amplify.app/status) reads Amplify's own metrics for the last 24 hours and the live state of six alarms ([`lib/aws-metrics.ts`](../lib/aws-metrics.ts)); the alarms are one CloudFormation template ([`infra/alarms/template.yaml`](../infra/alarms/template.yaml)). Each API request writes one line to CloudWatch Logs with its time and the part spent in Postgres. The production role may only read metrics and alarm states. More in [OBSERVABILITY.md](OBSERVABILITY.md). |
| Amplify environment roles and secrets | Each environment runs on an IAM role written for it (full role-permissions mode with a least-privilege role): build and runtime logs, the cache, its own backend, Bedrock models and the one guardrail. The visitor-hash salt is an Amplify secret. No AWS key is stored in code. |

**What the watch does and does not do.** The weekly watch finds a newer IRS file and rebuilds the data. It does not load that rebuild into production by itself. A person reads the difference and loads it ([RELEASE.md](RELEASE.md)). On December 25, 2026 the status page showed a newer e-Postcard file, posted December 24, found and not yet loaded.

## Built with the AWS Agent Toolkit

Claude Code, as the coding agent, used the Toolkit's Amplify skill to set up the local stack, write the migrations, create the app, connect Bedrock, load the data and deploy both copies.

- [`AMPLIFY-SKILL.md`](AMPLIFY-SKILL.md) shows the skill call from the session log and maps each skill rule to the file it shaped.
- [`agent-log.md`](agent-log.md) is the step-by-step build log.
- [`agent-toolkit-proof/`](agent-toolkit-proof/) holds the command output: the CLI version, the installed skills and each deploy.

## Security

[`SECURITY.md`](../SECURITY.md) lists each risk with its control and what checks it. In short:

- Content security policy, HSTS and framing protection on every response ([`next.config.ts`](../next.config.ts)).
- Daily limits use a salted hash of the address and the day, so no address is stored.
- API keys are stored as SHA-256 hashes.
- Pages for groups with missing years carry `noindex`.
- The site has no accounts. It is ready to use without one, and it is free of tracking.

## What a visitor can do

| Page | What it does |
|---|---|
| [Two-minute tour](https://third-strike.amplify.app/tour) | One made-up booster club from "2 years missing" to the date, the second opinion and a live try at changing the answer. No sign-in. |
| [Check a group](https://third-strike.amplify.app/check) | Search by name, school or EIN. Spelling mistakes are fine. A group in any state can work out its date from the month its tax year ends and the last year it filed. |
| [A group's page](https://third-strike.amplify.app/org/sample) | Status, the date to file by, the years on record, the steps, a calendar reminder, an email reminder, "Send to the treasurer" with the date filled in, and a printable page with a QR code. Every group page also has a [Spanish version](https://third-strike.amplify.app/es/org/sample): the same status, dates and steps, and a letter for whoever files, all written by code. |
| [Could this be wrong?](https://third-strike.amplify.app/org/sample#second-opinion) | AI on Amazon Bedrock argues each side from numbered IRS facts and a referee explains the answer. Code checks every claim, and the measured rule has the last word. |
| [Get a signed copy](https://third-strike.amplify.app/org/sample) | Each card can be signed with an AWS KMS key and checked in your own browser. |
| [Check a whole list](https://third-strike.amplify.app/bring-your-list) | Upload a CSV or Excel file, or paste names. The file stays on your device. Download the results or print reminder letters. |
| [State by state](https://third-strike.amplify.app/map) | A map with one square per state: how many groups have two years missing, their share of every group in the state's IRS file, the next last day to file, and how many dates come up in the next 90 days. The same figures sit in a table under it. |
| [For school districts](https://third-strike.amplify.app/for-districts) | Type the ZIP codes a district serves; every PTA, PTO, booster club and school foundation there is gathered from the IRS file, checked, and ready as a CSV. |
| [Learn](https://third-strike.amplify.app/learn) | The rules in plain words, how to sign in to the IRS site, a glossary and sources. |
| [Proof](https://third-strike.amplify.app/proof) | How well the rules predicted two past years, and a sealed list for a pilot. |
| [Try to change the answer](https://third-strike.amplify.app/change-the-answer) | Six live attempts to change a group's answer or its date: a hostile note to the AI, direct database writes, a moved File by date, the public key, and the log. Each shows what was sent, what Postgres said back and which guard held. |
| [Developers](https://third-strike.amplify.app/developers) | A free API key in one click, a live console, an OpenAPI document and an MCP server for AI assistants. |
| [Status](https://third-strike.amplify.app/status) | Speed, errors, alarms, the weekly IRS watch and the month's running cost. |
| [How it is built](https://third-strike.amplify.app/stack) | The architecture, each AWS service, and the cost. |

## How a data release goes live

Each rebuild is loaded into the preview site first. [/status](https://third-strike.amplify.app/status) compares preview with the live site under "Next release", with four checks and one checksum over every row. The owner loads it into production after reading the difference. The runbook is [RELEASE.md](RELEASE.md).

Two further steps exist, and neither has run on a real release. [A promotion gate for code](PROMOTION-GATE.md) is built and unit-tested, and it has never run on a release. [The monthly IRS file as a pull request](MONTHLY-FILE-AS-PULL-REQUEST.md) is prepared (a script and tests) and has never been used.

## Guides

One page each, with screenshots: [for a treasurer](guides/treasurer.md) ([en español](guides/tesorero.md)), [for a school district office](guides/district-office.md) and [for a developer](guides/developer.md). The index is [guides/README.md](guides/README.md).

## Licence and credits

Code under the [MIT licence](../LICENSE). The Epilogue typeface is under the SIL Open Font License. Photographs are public domain, from the Library of Congress and Wikimedia Commons ([credits](https://third-strike.amplify.app/about#credits)). Data: the public IRS files listed in [RULES.md](RULES.md#sources).
