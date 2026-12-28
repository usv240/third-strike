# Agent log

How Third Strike was built with the AWS Agent Toolkit and its Amplify skill (skillVersion v3), with Claude Code as the agent.
Proof files (CLI version, installed skills, skill metadata) are in `docs/agent-toolkit-proof/`.

## Dec 13, 2026

- Loaded the `aws-amplify` skill and read its references: getting-started, backend-local-setup, backend-database-orm,
  backend-migrations-create, backend-auth-config, backend-migrations-seed-types, backend-local-run, postgres-best-practices.
- `aws amplifygen3 local init --type fullstack` created `amplify.jsonc` and the local backend. Email sign-up is turned
  off in `backend.auth` because the site has no accounts.
- First migration `20261213184020_core_schema.sql`: `pg_trgm` and `unaccent` from the allowlist, an immutable
  `ts_unaccent` wrapper for the generated search column, 14 tables, row level security on every table with no grants to
  `anon` or `authenticated`. The Next.js server is the only reader, through `@aws-amplifygen3/db-js`.
- `pipeline/rules.py` (the date rules) with 12 unit tests, all passing. `pipeline/build_seed.py` turned the IRS Georgia
  file into seed SQL. `local backend seed --file` returned HTTP 413 for the 15 MB file, so it was split into 19 parts
  under 900 KB; all loaded (63,316 groups).
- App: Next.js 16.5.1. Carbon card, timeline, group page with calendar feed, search (full text plus trigram, 3 to 45 ms
  locally), landing page, info button on every control (Base UI Popover, 124 registry entries).
- Design checks: the taste skill's inspector at 1440, 768 and 390 px. Landing page 0 FAIL; group page 0 FAIL in app mode.
  Fixed on the way: phone header overflow, headlines over two lines, grid overflow on phones, list numbers removed by the
  CSS reset.
- Found while building: three "groups like yours" counts rebuilt from rounded percentages were off by 1 to 3. Re-ran
  `peers_counts.py` and used the exact counts.
- `npm run build` passes.

## December 13, 2026 (evening): public repo, sealed pilot, first cloud deploy, second opinion

- Public repo `usv240/third-strike` (MIT) created with `gh`. The pilot pre-registration, cohort fingerprint, counts,
  input checksums and `cohort.py` were published in the GitHub Release `pilot-cohort-2026-12-13`, before any note was
  sent, and the release page plus the three IRS input files were captured by the Wayback Machine
  (captures dated 2026-12-13 22:11 to 22:12 UTC).
- `aws amplifygen3 create --name third-strike` (kept the existing `amplify.jsonc` deploy and backend blocks), local
  `npm run build`, then `aws amplifygen3 deploy` to `preview`: migration applied in 24 s, built in 22 s, deployed in
  59 s total, `/health` 200. The deploy's security lint listed `no_api_grant` on every table, which is intended (no
  Data API access; the server reads through db-js), and `function_search_path_mutable` on `ts_unaccent`, queued for a
  follow-up migration.
- `aws amplifygen3 backend seed --env preview --file pipeline/data/georgia-full.sql`: the whole 15 MB seed in one
  transaction in 24 s through the Postgres relay (the cloud path has no 900 KB limit). `db query` confirmed 63,316 groups.
- Security headers in `next.config.ts` (`headers()`): CSP with `frame-ancestors 'none'`, HSTS, X-Frame-Options,
  nosniff, Referrer-Policy, Permissions-Policy, as the skill's security section asks.
- `aws amplifygen3 integration connect bedrock --name ai --env preview` (no `--arn`, so each role picks its model);
  `SITE_URL`, `NEXT_PUBLIC_REPO_URL` and a secret `VISITOR_SALT` set with `var set`.
- Second opinion ("Could this be wrong?"): Bedrock Converse with a forced tool call for JSON. Two Amazon Nova 2 Lite
  sides, a Claude Haiku 5.5 referee, code checks on every claim (cited IDs exist; every number appears in a cited fact),
  and a code guard on the referee. About $0.002 and 2.5 s per run, stored per decision-fact hash and prompt version.
- Debate eval on 200 Georgia groups from the November 16, 2025 snapshot with known outcomes (`pipeline/eval/`), fact
  sheets citing November 2024 rates only. Prompt v1: 116 of 1,086 claims crossed out (mostly "Form 990-N" read as a
  number), referee said "check first" for 176 groups with no link to outcomes, guard overruled all 176. Prompt v2 fixed
  the form-name check and tagged measured signs: 10 of 1,062 crossed out; final "check first" for 4 groups, 3 filed in
  time. Prompt v3 keeps the tags out of user-facing text (code also scrubs them): 19 of 1,123 crossed out, final "check
  first" for 5 groups. The referee does not beat the plain rule at predicting who files; docs/debate-eval.md has the
  table. Each run about $0.35.
- Four public-domain photographs (Library of Congress, Wikimedia Commons) found and downloaded with the taste skill's
  `assets.mjs`, credits in `docs/photo-credits.json` and the footer.

## 2026-12-13, late evening: the remaining pages, the API and the MCP server

- Stack page gained four real screenshots captured from the running site (`scripts/shots.mjs`).
- Public API under `/api/v1` (orgs, timeline, search, batch, stats, releases, rules) and an OpenAPI 3.1 document.
  Starter keys are made on `/developers`, stored as SHA-256 hashes, 200 calls a day for 30 days, 10 a second; a shared
  demo key gives 300 a day per visitor. Every response is `private, no-store`, with rate-limit headers.
- MCP server at `/api/mcp`: Streamable HTTP in stateless mode, tools `check_group`, `search_groups`, `explain_rule`
  and the resource `thirdstrike://release/latest`. Handshake calls check the key without counting.
- `/bring-your-list`: CSV, tab-separated text and .xlsx are read in the browser (the .xlsx reader uses the built-in
  DecompressionStream); only names, cities and EINs are sent, 50 rows at a time, to trigram and full-text matching.
  Five presets are drawn from the loaded release. On the messy preset, 29 of 30 rows found a group and 1 asked for a pick.
  Results download as CSV, and reminder letters print one per page.
- `/about` with a corrections and opt-out form (writes `feedback` and `opt_out`), `/status` reading Postgres live,
  and a printed QR code to each group's calendar file.
- Fixed iCalendar escaping of semicolons in the calendar feed.
- `npm run build`, then `aws amplifygen3 deploy --env preview`: no new migrations, built in 18 s, deployed in 8 s
  (`docs/agent-toolkit-proof/04-deploy-preview-3.txt`). Every new page and endpoint answered 200 on preview.

## 2026-12-13, night: production

- The owner approved the production deploy. Production started empty, as the skill's environment reference says
  every new branch does, so the agent set it up by hand: `integration connect bedrock --name ai --env production`,
  `var set NEXT_PUBLIC_REPO_URL`, `var set VISITOR_SALT --secret` (a fresh value, not preview's) and
  `var set SITE_URL=https://third-strike.amplify.app`.
- `npm run build`, then `aws amplifygen3 deploy -e production`: both migrations applied
  (`docs/agent-toolkit-proof/05-deploy-production-1.txt`). The `no_api_grant` warnings are expected: row level security
  is on and nothing is granted to the browser.
- `aws amplifygen3 backend seed --env production --file pipeline/data/georgia-full.sql`, then a `db query` count:
  63,316 groups, IRS files dated December 8, 2026.
- One real second opinion on production: $0.0019. The managed firewall answered 403 to a request with no User-Agent,
  so the test scripts and curl checks send one.
- Tests added: 31 unit tests (Vitest), an API and MCP contract test that runs against any address (7 of 7 on
  production), and 16 Playwright tests on desktop and a Pixel 7 profile (16 of 16 on production). Lint went from 8
  errors to none by replacing state set inside effects with one `useSyncExternalStore` hook.
- Every later change went to preview first, passed the browser tests there, then went to production
  (`05-deploy-production-2.txt`).

## 2026-12-13, late night: fixes from my sixth review

- The free plan pauses a backend after 7 days with no use (skill: `backend-environments.md`). `app get` showed
  1.05 BCU-hours used this month, so a daily read costs little: `.github/workflows/keep-awake.yml` reads `/status`,
  the sample group and `/api/v1/stats` every day. `.github/workflows/check.yml` runs types, lint, unit and rule tests
  on every push.
- The README's local seed step used the wrong syntax. The skill gives `local backend seed --file <path>`, and the agent
  log above records HTTP 413 above about 900 KB, so `pipeline/split_seed.py` splits the slice into two parts under
  800 KB. Part 2 was run with `--file` against the local stack to prove the command.
- Search: Enter now opens a group only for an EIN or a clear name match, and otherwise keeps the list open. Proof:
  `backtest_ab.py` prints every headline figure (rules A and B together); it found the 2025 "caught" count was 1,661,
  not 1,662, and the site now says so. Dates are computed in Eastern time everywhere, which also removes a hydration
  mismatch on group pages. Fiscal-year groups are labelled by the year the tax year begins, as the e-Postcard asks.
- Second opinion, prompt debate-v4: code now crosses out any claim of a late fine for an e-Postcard filer (the IRS
  charges none) and any "could be a mistake" point that cites no sign of a delay. With no sign on the sheet, code
  writes that side's one line instead of asking the model to argue a side it has no facts for.
- Branded not-found and error pages, a favicon from the carbon mark, a share image of the made-up sample card,
  `robots.txt` and a sitemap.

## December 18: the verdict guard, the roles check and the test page

- Read the skill's `backend-auth-data-api.md`, `backend-auth-keys.md`, `backend-auth-grants-rls.md`, `backend-migrations-create.md`,
  `backend-endpoint.md`, `backend-local-commands.md` and `backend-local-run.md` before touching the schema.
- `aws amplifygen3 db query --env production` (read only) counted stored verdicts that differ from the rule: 0 of 5, so the new
  guard needed no change to existing rows.
- `aws amplifygen3 local migration create --description "verdict guard and attempt log"` made the third migration:
  `public.rule_verdict(ein)`, a trigger that keeps out any stored verdict that differs from it, and `public.tamper_attempt`, a
  log whose updates, deletes and truncates are turned away. `aws amplifygen3 local run` applied it.
- The skill notes that the database's own login cannot switch roles, so `scripts/roles-check.mjs` tests the browser roles through
  the Data API with the publishable key, and the site's own connection through Postgres. Local result: 63 of 63 visitor requests
  held, 5 of 5 signed-in requests held, 0 of 600 wrong answers stored with the guard on, 400 of 600 with it switched off inside a
  rolled-back transaction, 200 of 200 right answers stored as a control. Row level security was removed one layer at a time on
  the groups table and put back: 0 rows, 0 rows, then 1,000 rows with both guards off.
- New page `/change-the-answer` runs five tries live on the sample group (a hostile note to the AI referee, two database writes,
  the publishable key over the Data API, and a delete on the log), plus a note in the visitor's own words. Database tries run in
  a transaction that is always rolled back.
- 44 unit tests, 22 browser tests on desktop and phone, types and lint pass. Design inspector: 0 fails on the new page.

## December 18, later: the date guard, the v5 test, the tour and tests against the live site

- `aws amplifygen3 local migration create --description "date guard on org"` made the fourth migration. It carries the date rule
  from `pipeline/rules.py` into SQL (federal holidays, the next business day, each due date) and adds a trigger on `public.org`
  that keeps out a card whose years missing, cancel date, next due date, File by date or status differ from the rule. Applied
  migrations are left as they are; this is a new file.
- Checked before it shipped: the SQL business-day step against Python on every day from 2019 to 2033 (5,479 days, 0 differ),
  and the whole SQL rule against every stored card (63,316 of 63,316 agree) on the local stack, on preview and on production
  (`aws amplifygen3 db query --env <env>`, read only).
- `node scripts/roles-check.mjs --local`: 71 of 71 visitor requests held (15 tables, every action, and the 11 database
  functions), 5 of 5 tries to become a signed-in user held, 0 of 600 wrong answers and 0 of 600 wrong dates stored with the
  guards on, 400 of 600 and 600 of 600 with each switched off inside a rolled-back transaction, 200 of 200 controls stored
  each time.
- Second opinion, prompt debate-v5: missing tax years are named with their due dates, and the referee's summary now goes
  through the same checks as the two sides. Ran the 200-group test on it (`npx tsx scripts/debate-eval.ts`); the first pass
  showed the new summary check was too strict, so it was tuned and 69 groups were run again. Result and method in
  `docs/debate-eval.md`. Bedrock cost of the whole exercise: about $0.30.
- `/change-the-answer` has a sixth try (move the File by date by one day), shows a reading from the database as the page loads,
  and sends an answer to the database on every AI try. `/tour` walks the sample group from "2 years missing" to the held
  answer. `/check` works out the date for a group in any state from two answers, in the browser, with a TypeScript copy of the
  date rule held to the Python one by a unit test.
- `aws amplifygen3 deploy --env preview` (deployment 6zbealvphb, migration applied in 8.2 s), then the roles check, 7 API tests
  and 39 browser tests against preview. `aws amplifygen3 deploy -e production` (deployment 8zma5es593, migration applied in
  10 s), then the same three against production: 71 of 71, 6 of 6 tries held, 7 of 7 and 39 of 39.
- A new workflow, `.github/workflows/live.yml`, runs the API tests, the six tries and the browser tests against production on
  every push and once a day. It needs no key or secret.
- 63 unit tests, types and lint pass (`npm run check`, which now runs `next typegen` first so it works on a fresh clone).

## December 22: every state, signed cards and the IRS watch on AWS

- The four national IRS files (`eo1.csv` to `eo4.csv`, posted December 7) hold 1,990,063 rows; their Georgia rows match
  `eo_ga.csv` exactly. `pipeline/build_national.py` keeps, outside Georgia, the school groups (NTEE B94 or the school name
  test the district builder uses), the youth leagues and every group with two years missing or past its last day: 202,269
  groups in 58 states and territories (and 138 the file gives no state), written as four SQL parts of about 12 MB. Each state adds a row to the new
  `public.state_load` table, so the stats API and the pages say how much of a state is loaded.
- A new migration (`state_load_and_signed_cards`) adds `state_load`, `signed_card` and `irs_watch_run`, each with row level
  security and no grants, and a trigger that keeps signed cards and watch runs as written. Applied on preview, then on
  production (deployment sdgv9wo1tz, 8.6 s). The four parts were loaded with `aws amplifygen3 backend seed --env <env>`,
  about 85 s each: 265,585 rows (with the sample), 143 MB of the 1 GiB the free plan allows. Every row passed the date
  guard as it was written, and the SQL rule run over the whole production table afterwards agreed on 265,585 of 265,585.
- AWS KMS key `alias/third-strike-signing` (ECC P-256, sign and verify). "Get a signed copy" signs the SHA-256 of the card's
  lines; `/verify/<digest>` checks it in the browser with WebCrypto, and openssl `dgst -sha256 -verify` gave "Verified OK"
  on the sample card. The runtime roles may sign only with `ECDSA_SHA_256` and read the public key.
- The weekly IRS watch now runs on AWS: an EventBridge Scheduler schedule (Mondays 13:17 UTC, two retries) starts the Lambda
  `third-strike-irs-watch`, which signs its report with the same key and posts it to the site; a report with a bad signature
  gets 401. First run on production: stored, gates passed, no newer file. The GitHub workflow stays as the second runner.
- List matching with every state loaded: a batched lateral query (eight names per statement) measured 1.3 to 4.6 s per
  batch against 86 to 421 ms for one name alone, so each name keeps its own query, now with an 8 s limit and one retry. A
  list column for State scopes the match, and search no longer opens one of two groups that share a name on Enter.
- 128 unit tests and 15 pipeline tests pass; the national, signed copy and IRS watch browser tests pass on preview.

## December 22: the national rebuild in the IRS watch

- `pipeline/build_national.py` now holds each of the 1.8 million master file rows as one packed string of the 13 columns
  it reads, and counts shared names only for rows with a group number. Peak memory went from 3,943 MB to 946 MB; the four
  SQL parts and the counts file are byte for byte the same as before.
- `pipeline/irs_watch.py --national` reads the four national file dates and the new `/api/v1/coverage` (each state's
  groups and the IRS file date it was loaded from). When a national file is newer, or with `--force-national`, it
  downloads them, rebuilds every other state, compares each state's count with the live one and records the SHA-256 of
  every input and part. Gates: the regional files carry exactly `eo_ga.csv`'s Georgia rows, the total stays within 5% of
  the live load, and no loaded state drops out. Three new pipeline tests cover the gates (18 in all).
- The Lambda now runs the watch with `--national`; `{"force_national": true}` forces the rebuild. First forced run on AWS:
  90 s, 1,882 MB at peak (memory raised to 3,008 MB for headroom), every gate passed, 202,269 groups and every state's
  count equal to the live one, report signed and stored. Its four part hashes match a rebuild on a Windows laptop byte for
  byte. /status now says so. The GitHub runner passes `--national` too. Loading a rebuild stays a reviewed step.
- "Copy link" under each card is now "Send to the treasurer": the card's status, its date to file by and the page's link,
  filled in from the same card copy (`lib/share.ts`). Phones open their own share sheet; elsewhere a menu offers a text
  message, an email or a copy, with the message shown first. The button count under the card stays the same. Two unit
  tests and one browser test (132 unit tests in all).
- A baseline on /proof ("Against the usual rule", `pipeline/analysis/baseline_naive.py`). On the same archived Georgia
  files (re-downloaded from the Wayback Machine; the published 1,926 of 2,570 and 1,661 of 2,261 reproduced exactly), the
  rule as it is usually told, three years after the last tax year filed, flags 1,080 of 2,570 and 841 of 2,261 and never
  the right day: a median of 135 days early. Rule A alone flags 1,150; rule B for never-filed groups brings it to 1,926.
  Stacked tables on phones now keep the same inset on every card.

## December 22: the group page in Spanish

- `/es/org/[ein]` gives every group's answer in Spanish: the carbon card (`CarbonCard lang="es"`), "Qué significa",
  "Qué hacer ahora" and "Carta para quien presenta", a short letter with the group, the answer, the date and the page,
  ready to copy, text or email. `lib/explain-es.ts` writes each sentence from the same IRS fields and rule as
  `lib/explain.ts`; the AI writes none of it. Dates read "17 de mayo de 2027". The English page links to it ("Ver esta
  página en español"), both pages name each other in `alternates.languages`, and the content carries `lang="es"`, so
  screen readers switch voice. 19 Spanish info entries, with the popups marked `lang="es"`.
- Links go to the IRS page in Spanish where one exists (revocation and reinstatement); the e-Postcard and Form 990 pages
  exist only in English, so the steps say "(en inglés)".
- 25 unit tests: for every status, before and after the next form opens, the Spanish card keeps the English card's
  colour, date and stamp kind and has no English words left, and the summary has one paragraph per English paragraph.
  That test found `meaning()` reading the real clock for the opening-day sentence; it now uses the clock it is given.
  One browser test follows the link from the English sample and back (157 unit tests in all).
- The Spanish has not yet had a native speaker's read; that is the owner's next step.

## December 22: a second source, and a code on the paper that checks it

- `pipeline/analysis/crosscheck_propublica.py` compares 300 Form 990 and 990-EZ filers, drawn from the live database by a
  fixed seed (100 with two years missing, 100 with one, 100 on track), with ProPublica's Nonprofit Explorer API, one
  request a second. ProPublica's own copy of the IRS master file (dated November 19) has the same latest tax year for 267;
  the other 33 are each one year newer here, from our December 8 IRS file. Of the returns ProPublica lists, 155 match
  our latest year, 113 are older (return data is released months later), 31 groups have none, and one group, EIN
  04-2439882, has a scanned Form 990 for a period ending December 2024 that neither master file copy shows. Its card
  already reads "Check, then file" with the IRS look-up first, as every 990 and 990-EZ card does. The sample and every
  row's result are in `pipeline/analysis/crosscheck/`; four pipeline tests cover the comparison (22 in all). /proof has
  the new section "Checked against a second source"; every real group page that files Form 990 links to its ProPublica
  page under "Check it with the IRS".
- "Print the carbon copy" now asks for the signed copy first (stored once per IRS file, so a repeat is quick; five
  seconds at most, then it prints anyway) and puts its QR code on the paper under the card: scanning it opens /verify,
  where the phone checks the KMS signature. The Spanish page prints the same code. The sign API returns the code as SVG.
  Decoding the printed PDF gives the /verify link. One browser test.
- Stacked tables on phones no longer keep the scroll box's 520 px minimum width, so long cells wrap.

## December 22: which district rows start ticked, and a list from Texas

- The district page ticked every name with "education foundation" in it. Measured on every Georgia candidate
  (2,569 rows) and 3,000 education foundations nationwide, that ticked medical, trade, church and fraternity funds:
  in the sample DeKalb ZIP codes, Shriners Education Foundation (IRS code P20), Pritam Adhikari Education Foundation
  America (P30) and West Georgia Pharaoh Education Foundation (O50), plus Atlanta School of Gymnastics Mens Booster Club
  (N12) through the word "school". The activity code alone could not fix it: real district funds are coded P20
  (Skaneateles), T30 (Klein ISD) or not at all. What separates them is what the name puts in front of "Education
  Foundation": a district fund names its place.
- The rule is now `lib/school-group.ts`, a pure module with 10 tests. An education foundation starts ticked when it is
  named for its own city, a county, a parish or a district ("Smyrna", "Douglas County", "Lufkin ISD"), or carries a
  school-support code (B11, B12, B20 to B29) without a word like chamber, research, church or memorial. When the name
  gives only a word such as "Bartow", the district query asks the IRS file whether any group in the same state is named
  "Bartow County"; that finds Bartow, Ben Hill, Gilmer, Paulding and Whitfield in Georgia, and never a family name or a
  state. "Hs", "Ms" and "Highschool" now read as school levels (50 more Georgia high school boosters start ticked), and
  a school or academy of gymnastics, dance or karate does not. Of the 3,000 education foundations, 1,140 start ticked
  on name and code alone, before the county look-up (2,722 did before); a hand check of 60 of them found about 55 clearly a school district's fund. Every row still
  shows, so the office can tick the rest.
- A sixth preset, "Texas booster clubs": 150 boosters at Texas high and middle schools from the national file. Running
  it by name and city alone (no EINs) found the timeout it was meant to find: 50 names at once took longer than the
  gateway allows, because a name of common words ("high school softball booster") is a close spelling of about 15,600
  groups nationwide and each takes half a second. The matcher now asks the word index first for every typed word in
  each IRS spelling ("booster" or "boosters", "PTA" or "parent teacher association"), and keeps that answer only when the
  best hit reads almost the same (similarity 0.8) and, if a city was typed, is in that city; anything else takes the
  full search as before. Side by side with the old matcher on the same rows: Texas 149 of 150 right and "high" (old
  147, two moved from the pick step to "high", no wrong "high" in either), Georgia PTA units 150 of 150 in both, the
  messy list unchanged (24 found, 6 to pick). Ten rows take 0.6 seconds instead of 5.9; fifty take about one second.
- The preset CSV download now carries the state column, so a downloaded Texas list keeps matching in Texas.

## December 23: audit 14 fixes

A strict judge audit of the live site scored 14 of 20 and found five bugs. Each was reproduced, fixed, checked on preview and then on production.

- The list allowance counted 50-row batches, so two pasted names used one of 60 batches and the audit was locked out on its first try. It now counts only rows looked up by name (3,000 a day). A row with an EIN is one index lookup and is always free, so the presets and the district page never use it: a 150-row preset on preview added 0 to the count, and two pasted names added 2.
- When matching stopped, the message sat 1,900 px above the results and every row said "Checking" for good. The message now sits under the results heading, unchecked rows say "Not checked yet", and a button checks only the rows left. The district page had no message at all and now shares this one.
- Pressing Check on a shared name left nothing to pick from: the button took focus from the box, and the box's close timer shut the list the press had just opened. The timer is now cleared, and focus returns to the box.
- ZIP 00000, which the IRS file uses for groups abroad, listed groups in Andorra and Afghanistan. ZIP codes below 00501 are now left out by name, and a ZIP code with no school group is named on the page.
- A CSV with a quote mark that never closes was read as one long row. The page now names the line.
- Smaller: a dark-mode row heading in the home page table (contrast 1.06 to 1), a space before a comma, "1 rows", and the pilot line on /proof.
- Left as is: the firewall turns away requests with no User-Agent. It is the Amplify managed firewall, which cannot be changed on the free plan, and every crawler the audit tried got through. The site opens in light mode by design, with a system choice in the theme switch.

## December 23: measuring the site on itself, and a load test

- Every API route now runs inside `observed()`: server time, database wait (through `AsyncLocalStorage` around the query helper), status and route pattern, written after the reply to `public.request_metric` and as a JSON line in the runtime log. A first version wrote CloudWatch Embedded Metric Format lines; the lines arrived in the runtime log but no `ThirdStrike` metrics appeared, since the Amplify runtime wraps each line in its own JSON, so plain JSON lines for Logs Insights replaced them.
- Browsers report Core Web Vitals to `/api/app/vitals` (page kind and device only). Migration `20261223123032_service_metrics` adds both tables, deny by default like every table.
- The first build failed: `/api/version` is prerendered, and reading the request there throws. The wrapper skips the build phase and reads the method inside a try.
- Load test on preview, before any fix: 100 visitors at once gave 3,477 errors. The runtime log said `too many connections for database "amplify"`: 39 server instances started, at 4 connections each, against a database limit of 150. Group pages were never cached (`private, no-store`) because the page read `searchParams` for the tour.
- Fixes: 2 connections per instance with a 10-second idle close and a 3-second wait cap; retry with jitter on 53300 and 57P03; the tour flag read in the browser, `revalidate = 3600` and an empty `generateStaticParams` on both group pages; search answers `s-maxage=600`; search tries the word index first and runs the trigram search only when the words leave room (identical top 10 on 10 sample searches; 2 to 4 ms against 435 to 508 ms).
- After: 100 visitors at once, 262 replies a second, median 120 ms, no errors, 100% from the edge. Uncached, every request a different group: about 50 replies a second at 50 visitors, with the searches past the database's limit answering "resting, try again". The load test is left out of the site's own figures by its User-Agent.
- Checks: 171 unit tests, 9 API contract tests on preview, 77 browser tests on preview and on production.

## December 23: CloudWatch alarms and a read-only metrics permission

- Six alarms on production, as the CloudFormation stack `third-strike-alarms` from [`infra/alarms/template.yaml`](../infra/alarms/template.yaml): server errors (ten 5xx in five minutes), slow replies (p99 over three seconds for fifteen minutes), database connections (120 of the 150 the database takes, the limit the load test reached), firewall blocks (300 in five minutes), the edge cache hit rate (under 40% for three hours; it ran 67% to 84% over the last day) and the weekly IRS watch Lambda failing. Amplify publishes no backend API series for this app, since the site reaches Postgres directly, so none of the alarms watch one.
- They are single-metric alarms at $0.10 a month each ($0.60 in all): the account's free 10 were already in use by other projects. They have no notification target yet.
- The production environment role gained one read-only statement, `ReadSiteMetrics`: `cloudwatch:GetMetricData` and `cloudwatch:DescribeAlarms`, for /status.

## December 23: Amplify's metrics and the alarms on /status

- Added `@aws-sdk/client-cloudwatch` 3.1195.0 (installed with `--ignore-scripts`; `npm audit` reads the same before and after).
- [`lib/aws-metrics.ts`](../lib/aws-metrics.ts) reads 24 hourly periods of the app's AWS/AmplifyGen3 series in one `GetMetricData` call, plus `DescribeAlarms` for the `third-strike-` alarms, each cached 10 minutes with `unstable_cache`. Any error returns nothing and logs the error name, so the page never waits on CloudWatch.
- /status gained the hourly request bars, six figures from Amplify and the six alarm states. The app and environment names come from `AMPLIFY_APP_NAME` and `AMPLIFY_ENVIRONMENT_NAME`, which Amplify sets for server code.
- Preview has no CloudWatch permission and logs `AccessDenied`, as intended. On production: 77 browser tests pass, and the page has no sideways scroll on a phone or a desktop.

## December 23: the running cost on /status, the database linter and a log filter

- [`scripts/cost.mjs`](../scripts/cost.mjs) reads the month's database compute from `aws amplifygen3 app get` (16.47 of the free plan's 100 BCU-hours on December 23) and sums the month's Bedrock calls on production with `aws amplifygen3 db query` (84 calls, $0.0345). It writes [`content/running-cost.json`](../content/running-cost.json), and /status shows it under the alarms. The Amplify skill's metrics guide says no CloudWatch metric counts database compute and that an absent figure is not zero, so the script stops when the figure is absent.
- `aws amplifygen3 db lint --env production --level performance` ran clean of problems: it lists one foreign key with no index (`org.release_id`, which no query filters on) and the tables with no API grant, which is the design, as the browser key is meant to reach nothing.
- Amplify stores each runtime line inside its own JSON, under `message`. A CloudWatch JSON pattern with wildcards on that field finds the site's request lines, and the README gives the command for failed requests. It found none in the last 24 hours.

## December 23: a strict review, a third rule and a neutral card

- A strict review of the live site by our AI reviewer, set up as a contest judge, scored it 14.5 of 20 and found that reinstated groups read "Last day passed": the count ran on from the form filed before the cancellation. 15,023 of the 22,346 cards in that state had a third date more than a year old, and 5,521 had a reinstatement date.
- Read Rev. Proc. 2014-11, section 9.01, from the IRS bulletin: a reinstated group's three years start again with the tax year in which the IRS approves the application. That is now Rule R in [`pipeline/rules.py`](../pipeline/rules.py) (`restart_year`) and in SQL (`public.restart_year`, a four-argument `public.due_dates`, and a new `public.org_date_fault`).
- Measured the posting lag on production before choosing a cut: of 15,059 cancellations since 2019 the median is 89 days after the third date, the 90th percentile 271 and the 99th 1,353. A group still listed more than 365 days after its third date now has the status `unclear`, shown as "Check the IRS record", with four steps in English and Spanish.
- Two new migrations, applied to preview first. The first recomputes every Rule R row in one UPDATE with the date guard on. Rebuilding Georgia with the new Python rule then differed from preview by three rows: six reinstated groups stored as `new` with no reinstatement date. A second migration copies the date from `public.revocation` for those. Applied migrations were left as they are.
- After both, on preview and on production: 265,585 of 265,585 rows agree with the SQL rule. A national rebuild with the Python rule matches the database row for row on the 40,089 rows both hold.
- Search: a name with "Boosters" now asks for both spellings (`to_tsquery` with an OR group), and Enter opens a group only when its name equals what was typed. A term with no letter or digit returns an empty list before the database, and a statement timeout returns 200 with "add a word".
- District lookup: `explain` on preview showed the ZIP list cast to `text[]` kept Postgres off the `org_zip` index, because `zip5` is `char(5)`. Cast to `bpchar[]`, and county names are read once per state and cached. Five and forty Georgia ZIP codes answer in about a second.
- Also fixed: a malformed Origin header gets 403; a note the firewall turns away says so; an unknown signed-copy code gets its own page; the tour link; kind labels read the name before the NTEE code; CSV cells that would run as a formula are written as text; the search form has a page to go to with scripts off (`/check/results`); `/es` and a Spanish not-found page; link contrast on pink paper in the dark theme.
- The printed card is one Letter sheet in English and Spanish: the card and its two QR codes down the left, the meaning, the years and the steps down the right. A browser test prints four group pages and counts the pages.
- `scripts/roles-check.mjs` now covers all 22 tables and 14 functions: 102 of 102 visitor requests held on preview and on production. The local stack holds an older draft of one December 18 migration, so the ablation rows on the page stay from December 18.
- Recounted from production: Bedrock, 120 live calls on production and preview for $0.05; Georgia school groups, 613 of 2,193 behind, 25 of them on the new card.
- A backup of the 49,327 production rows the migrations could touch was saved outside the repository before the deploy.
- Checks: 178 unit tests, 30 pipeline tests, 90 browser tests on preview and on production (6 skipped by design).


## December 24: the reinstated groups outside Georgia, and the Lambda on the new rule

- The reinstated-count rule widened the national set. A full export of the 202,269 production rows outside Georgia matched the
  rebuild on every row and every computed field, and the rebuild held 7,767 groups more: 7,765 reinstated groups counting
  from their approval year and 2 inside the cancellation window. A delta file of those rows, their 8,116 revocation rows and
  each state's `state_load` count went to preview first, then production, with `aws amplifygen3 backend seed` (about 40 s each).
- After the load, on preview and on production: 273,352 of 273,352 rows agree with the SQL rule, 210,036 groups sit outside
  Georgia, `state_load` adds up to the same 210,036, and 15,537 cards count under the reinstated rule. The database is 159 MB
  of the 1 GiB the free plan allows.
- The IRS watch Lambda now packages the same `pipeline/rules.py` as the repository; the function's code hash equals the hash of
  the zip `infra/irs-watch/package.py` writes. A forced run rebuilt every other state in 87 seconds at 1,895 MB, passed every
  gate and stored a signed report: 210,034 groups as of December 24, two fewer than the December 20 load because two
  cancellation windows closed in between (one in Missouri, one in Tennessee). A laptop rebuild as of the same day gives the same
  five SHA-256 part hashes, byte for byte.
- The local stack held an older draft of one December 18 migration. It was reset, all 11 migrations replayed, and the rebuilt
  Georgia set loaded (63,316 rows, all agreeing with the SQL rule). `scripts/roles-check.mjs --local` then ran on today's 22
  tables and 14 functions: 102 of 102 visitor requests held; with the guards on, 0 of 600 wrong answers and 0 of 600 wrong
  dates were stored; with each guard switched off inside a rolled-back transaction, 400 of 600 and 600 of 600 were. The page
  "Try to change the answer" now shows that run. `scripts/school-count.mjs` returned the figures the site already carries
  (613 of 2,193 school groups behind).
- Checks: 178 unit tests and 30 pipeline tests.

## December 24: audit 16, cancelled groups, and the figures read from the data

- The sixteenth review scored the live site 14.5 of 20 and listed its defects. Each one, the change and the check
  that guards it is in [`found-and-fixed.md`](found-and-fixed.md). The largest: listed groups read as cancelled, cancelled
  groups had no page, the backdating day was counted from the wrong date, and a sentence was written around a missing date.
- One migration, [`20261224091355_cancelled_groups_and_records_to_check.sql`](../migrations/20261224091355_cancelled_groups_and_records_to_check.sql),
  added `public.cancelled_group` with its guard trigger and changed the rule in SQL. It went to preview first (applied in
  1 minute 51 seconds, 273,352 of 273,352 rows agreeing), then to production with `aws amplifygen3 deploy -e production`.
- The pipeline was rebuilt with approval months read from 1900. The difference from the live data was written as SQL per
  environment and loaded with `aws amplifygen3 backend seed`: 12,845 changed Georgia rows, 49,971 new or changed rows in
  other states and 158,380 cancelled groups. Preview first, then production after the owner's yes. Afterwards, on both:
  290,922 of 290,922 rows agree with the SQL rule, no cancelled group is in `public.org`, and the database is about 250 MB.
- Checks after the load: 305 unit tests, 38 pipeline tests, 137 browser tests passing on preview and on production (11
  skipped by design), 16 API contract tests on each.
- The IRS watch Lambda was updated to the same pipeline: the function's `CodeSha256` equals the SHA-256 of the zip
  `infra/irs-watch/package.py` writes from the committed files.
- `scripts/roles-check.mjs` now lists the new table and two functions it had left out: 23 tables and 16 functions, 108
  of 108 visitor requests held on the local stack and on production. With the guards on, 0 of 600 wrong answers and 0 of
  600 wrong dates were stored; with each switched off in a rolled-back transaction, 400 of 600 and 600 of 600 were.
  (Note added December 25, 2026: the count stays 23 on the live site. It becomes 24, with `public.release_fact`, once
  migration `20261225103000_release_facts.sql` is applied, and it is applied nowhere yet.)
- /stack now reads its group counts from the loaded data, as the home page and the API do, and /proof gained "Found and
  fixed". The README gained "Check it in two minutes", "What it covers, and what comes next" and four guides with
  screenshots taken from the live site ([`guides/`](guides/README.md)).
- `scripts/cost.mjs`: 21.75 BCU-hours of the free 100 used by December 24 and $0.04 of Bedrock on production. The log filter
  for failed requests listed 23 in 24 hours, all from the audit's half hour on December 23.
- The `live` workflow failed on the push: a name search on production passed its 2.5 second limit while other tests
  searched beside it. `EXPLAIN ANALYZE` (read-only) put 0.6 of 0.82 seconds in rechecking 19,675 trigram candidates,
  each through `ts_unaccent`. A thirteenth migration stores the folded name in a generated column on both tables and
  indexes it; the same plan took 0.19 seconds on preview's full data, and all 137 browser tests passed there three at
  a time (two had timed out before the change).

## December 24: preview-first releases, and audit 17

- A new IRS release now loads on preview first. `/api/app/release-summary` gives each copy's counts and one checksum over every
  row, `scripts/release-review.ts` compares the two copies, and /status shows the difference as "Next release"
  ([`RELEASE.md`](RELEASE.md)). [`SECURITY.md`](../SECURITY.md) lists each risk with the test that checks it.
- The seventeenth review scored the live site 13.0 of 20, with the article and the video still to come, and listed
  sixteen defects. Each one, the change and its check are in [`found-and-fixed.md`](found-and-fixed.md). The largest: a state
  typed after a name was read as part of the name, and a card with one year missing asked for a form still to open.
- Checks on preview: 319 unit tests, 38 pipeline tests, 18 API contract tests, and 141 browser tests passing with 11 skipped by
  design.

## December 24, evening: audit 18, dates that follow the calendar, and a shorter Proof page

- The eighteenth review listed twenty defects; each fix and its check are in [`found-and-fixed.md`](found-and-fixed.md).
- Found by us beside it: stored dates would have outlived their day. A fourteenth migration adds `rule_verdict_on(ein, day)`,
  and `lib/today.ts` moves a group on at every read once its last day is behind today.
- /proof opens with its result (1,926 of 2,570) and went from 4,262 to 1,888 words. "i" buttons that repeated a label are gone
  (193 texts to 144), and each one stays on the line of the words it explains.
- Checks before the deploy: 355 unit tests, 39 pipeline tests, types and lint clean.

## December 27: a state map, and the December 25 work goes live

- A new page, `/map`, shows every state as one square, shaded by the share of its groups with two years missing. The share is
  counted against every group in the state's IRS file (`state_load.in_irs_file`), because outside Georgia only some groups are
  loaded and a share of the loaded ones would mislead.
- Two slips caught before release. A first query counted groups three years behind as well, which made South Carolina and
  Tennessee look like outliers at 15% and 13%; with the label the cards use they are at about 3%. The first build then left
  out groups with no settled day to file, 28 in Georgia; a check against the database showed it.
- Two migrations ran on preview first: the school group indexes and `public.release_fact`.
- Checks on preview: 592 unit tests, 41 pipeline tests, 18 API contract tests, types and lint clean.
  Browser tests: 171 passed, 12 skipped by design, and one search passed its 5 second limit; that test then passed 10 of 10 times.

## December 27: the e-Postcard list of December 24

- The IRS posted a new e-Postcard list on December 24. The five master files and the cancellation list were downloaded again and
  are byte for byte the ones already loaded, so the only new input is the list (SHA-256 of the zip
  `56eb8c153e19c0b7dc6f1d3e15b754ec080910f20823facfd05da808c42c1595`).
- The comparison before the load found two gaps in the release steps; both are in [`found-and-fixed.md`](found-and-fixed.md) and in
  [`RELEASE.md`](RELEASE.md). 385 groups outside Georgia that filed would have kept their old answer, and 27 groups whose form first
  showed after their last day would have read "All good".
- The load: 1,138 groups with a newer form on record, no group added or taken out, and 1,743 names rewritten by the current name
  rules. "2 years missing" went from 67,407 groups to 67,037, and "All good" rose by 741.
- Preview first. A second export of every preview row matched the build on all 290,922 rows, 172 browser tests passed there (12
  skipped by design), 18 API contract tests, and the four release checks. Then production, after the owner's yes: 290,922 of
  290,922 rows agree with the SQL rule, and both sites show the checksum `3ce3f569a22c93c1`.
- Checks: 592 unit tests, 44 pipeline tests, types and lint clean.

## December 27: audit 19

- A new strict review of the live site scored it 16.0 of 20 and found seven things worth changing. Each is in
  [`found-and-fixed.md`](found-and-fixed.md) with the check that now guards it.
- The largest was in our own headline. The lead over the usual count comes mostly from groups that never filed, and the pages now
  give both parts. The school back-test was run again and gave the same figures, 72% found and 41% of the listed later cancelled.
- Checks: 598 unit tests, 44 pipeline tests, types and lint clean.

## December 27, evening: ranges, the worth of a round of notes, and shorter phone pages

- The IRS-watch Lambda was updated with the owner's yes, from the committed files. AWS reports the same SHA-256 as the local package,
  and the function is active. Its next regular run is Monday, December 28 at 13:17 UTC.
- The five back-test shares on Proof carry a 95% range (Wilson interval, `range95` in `content/stats.ts`). The headline 75% has a range
  of 73 to 77%, and the usual count's 42% a range of 40 to 44%.
- A new section, "What one round of notes is worth": 3,042 notes, 1,928 groups that went on to lose their status, and at least $530,200
  in IRS fees if all of them applied again.
- The live reading is from December 27: 99.58% of API requests answered without a server error over 30 days, 94.19% in under one second.
  The first meets its target of 99.5%, and the second is just under its target of 95%.
- On a phone, long detail on Proof, Stack and Status opens on request. The hiding is CSS alone, so the text stays in the page for
  print, search engines and browsers without JavaScript.
- Checks: 602 unit tests, 44 pipeline tests, 96 browser tests on two screens, types and lint clean.
