# Third Strike

**Live app:** https://third-strike.amplify.app

**Code:** https://github.com/usv240/third-strike

<!-- VIDEO: replace the next line with the published link. -->
**Video:** to be added

<!-- ARTICLE: replace the next line with the published link. -->
**Article:** to be added

[![check](https://github.com/usv240/third-strike/actions/workflows/check.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/check.yml) [![live](https://github.com/usv240/third-strike/actions/workflows/live.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/live.yml) [![keep-awake](https://github.com/usv240/third-strike/actions/workflows/keep-awake.yml/badge.svg)](https://github.com/usv240/third-strike/actions/workflows/keep-awake.yml)

A PTA, booster club or youth league keeps its federal tax exemption by filing one short IRS form a year. Miss it three years in a row and the IRS cancels the exemption automatically ([IRS](https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption)). Third Strike reads the public IRS files and tells a volunteer treasurer three things: how many years are missing, the last day to file, and the steps.

It is free and needs no account. It holds 290,921 groups in 59 states and territories, and the 158,380 groups the IRS cancelled in the last three years. Any other group gets its date from two answers, because the rule is federal.

Built for the AWS "Amplify Your Ideas" competition (Social good) with AWS Amplify Gen 3, Amplify managed Postgres and Amazon Bedrock, using the AWS Agent Toolkit.

**Third Strike is not from the IRS.** It explains public IRS rules. The IRS makes every decision.

![The result card for the made-up sample group](public/shots/carbon-card.jpg)

## Where a model is used, and where it is not

| Part | How it is answered | Model | What checks it |
|---|---|---|---|
| Years missing and the last day | The date rule in code ([`lib/date-rule.ts`](lib/date-rule.ts), [`pipeline/rules.py`](pipeline/rules.py)) | No model | A Postgres trigger works it out again on every write and refuses a row that differs |
| The status label | Code, from the count and the IRS record ([`lib/explain.ts`](lib/explain.ts)) | No model | The same trigger refuses a status that does not go with the years missing |
| The printed and signed card | Code writes the lines; AWS KMS signs their hash | No model | The signature is checked in the browser against the public key |
| The plain-words summary | Code, from the IRS fields | No model | A unit test writes every status with every date missing and in place |
| The second opinion | Amazon Nova 2 Lite sides and a Claude Haiku 5.5 referee | Amazon Bedrock | Code checks every point; the measured rule gives the answer; a trigger refuses a stored verdict that differs |
| The handover note | Claude Haiku 5.5, with Nova 2 Lite as backup | Amazon Bedrock | Code checks every sentence against the facts it cites ([`lib/ai/checks.ts`](lib/ai/checks.ts)); a failed one is crossed out, and with fewer than three standing code writes the note |
| The Spanish pages | Code, from the same fields and rule ([`lib/explain-es.ts`](lib/explain-es.ts)) | No model | The date and stamp come from the English card; unit tests |
| The name search | Postgres full-text and trigram search | No model in search. On a pasted list, Bedrock if switched on | A suggestion must be one of the groups the database found, and a person picks |
| The district tool | Code gathers school groups by ZIP code from the IRS file | No model | The office confirms each group; unclear names start unticked |
| The reminders | Code plans them from the rule's dates; EventBridge Scheduler and SNS send them | No model | Nothing goes out before the owner confirms the address |

The full table, with the files behind each row: [Proof](https://third-strike.amplify.app/proof#models). Try planting a mistake in a handover note: [Try to fool the note](https://third-strike.amplify.app/change-the-answer#fool-the-note).

## Measured results

Every figure has the command or page that prints it. `<data>` is a folder of the public IRS files named in [`pipeline/analysis/README.md`](pipeline/analysis/README.md).

| Result | Figure | How to check it |
|---|---|---|
| Georgia groups the IRS later cancelled that Third Strike had flagged in advance (November 2024 files) | 1,926 of 2,570 (75%) | `python -I pipeline/analysis/backtest_ab.py <data>` |
| The same cancellations flagged by the usual rule, "three years with no filing" | 1,080 of 2,570 (42%) | `python -I pipeline/analysis/baseline_naive.py <data>` |
| Where that lead comes from | 776 of the 1,926 had never filed, and the usual rule has no date for them. Among groups that had filed before: 1,150 against 1,080 | `baseline_naive.py` |
| School parent groups and booster clubs alone, both years together: cancelled groups flagged in advance | 92 of 128 (72%), against 58 (45%) for the usual rule | `python -I pipeline/analysis/backtest_school.py <data>` |
| Flagged school groups that were later cancelled | 92 of 227 (41%). Of those that had filed before, 87 of 181 (48%) filed in time | `backtest_school.py` |
| Flagged groups that were later cancelled | 1,928 of 3,042 (63%) | `backtest_ab.py` |
| Flagged groups that had filed before, and then filed in time | 612 of 2,000 (31%) | `backtest_ab.py` |
| Wrong answers stored with the database guard on, and with it switched off on a test copy | 0 of 600, and 400 of 600 | `node scripts/roles-check.mjs --local`, output in [`docs/roles-check.md`](docs/roles-check.md) |
| Sampled groups whose latest tax year matches ProPublica's Nonprofit Explorer | 267 of 300 (the other 33 are newer here) | [`crosscheck_propublica.py`](pipeline/analysis/crosscheck_propublica.py) |
| Unit tests | 627 in 56 files, passing on December 30, 2026 | `npm ci && npm run check` |
| Load on the preview copy, 100 visitors at once, popular groups served from the edge cache | 262 replies a second, median 120 ms, no errors | `node scripts/load-test.mjs` |
| The same with each visitor asking for a different group, 50 at once | 53 replies a second; 136 of 1,050 requests (13%) were told "resting, try again" | `node scripts/load-test.mjs` |
| Cost of the whole build, December 13 to 23, 2026 | $1.73 | Table on [How it is built](https://third-strike.amplify.app/stack) |

- **The IRS's own caveat.** The outcomes come from the IRS automatic revocation list, of which the IRS says: "System limitations cause some inaccurate revocation dates." ([IRS bulk data](https://www.irs.gov/charities-non-profits/tax-exempt-organization-search-bulk-data-downloads))
- **The back-test covers Georgia and two past years.** The November 2025 test gives 1,661 of 2,261 (73%).
- **The live site against its own targets, December 28, 2026.** 99.59% of API requests had no server error, past the target of 99.5%. 94.19% answered in under one second, still short of 95%. [Status](https://third-strike.amplify.app/status) shows today's reading. [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md) names each cause.

More figures and their methods: [docs/RULES.md](docs/RULES.md).

## Check it in two minutes

Four steps with the made-up sample group already filled in. No account, no key and nothing to type. The last one is yours to break.

1. **Open [the search, filled in with the sample group](https://third-strike.amplify.app/check/results?q=Maple%20Ridge%20Band%20Boosters).** You should see Maple Ridge Band Boosters Inc in Maple Ridge, GA at the top of the list, tagged "2 years missing". It is made up. Any names under it are real groups whose names come close.
2. **Open [its card](https://third-strike.amplify.app/org/sample).** You should see "2 years missing" and "File by May 17, 2027", the steps to file, and a calendar file with that day in it. May 15, 2027 is a Saturday, so the last day moves to the Monday. The stamp reads "File from Jan 1" until December 31, 2026 and "File now" from January 1, 2027. The group is made up and the card says so.
3. **Open [the test behind the date](https://third-strike.amplify.app/proof).** You should see that 75% (1,926 of 2,570) of one year's Georgia cancellations were on the list first, against 42% for the usual three-year count.
4. **Open [the try that stores a made-up answer](https://third-strike.amplify.app/change-the-answer?try=invent#try-invent).** You should see the try that writes "all clear" for the sample group, open with its last result: a "Held" stamp, "Held by: The database rule", and the database's reply, code 23514. Press the button to run it live and Postgres answers in its own words: `verdict guard: the measured rule gives "file_now" for group 1234567, so "all_clear" was kept out`.

Then [type your own school's PTA or your child's league](https://third-strike.amplify.app/check). The groups are real, from every state.

A longer walk and every test command: [docs/TESTING.md](docs/TESTING.md).

## Run it yourself

You need Node 22, Docker and the AWS CLI with `aws amplifygen3`. The lines are the same in bash and PowerShell.

```bash
npm ci
aws amplifygen3 local init --type fullstack     # once
aws amplifygen3 local run                        # backend on :3001, site on :3000
aws amplifygen3 local backend seed --file seed/georgia-1.sql
aws amplifygen3 local backend seed --file seed/georgia-2.sql
aws amplifygen3 local backend seed --file seed/cancelled-georgia-1.sql
aws amplifygen3 local backend seed --file seed/cancelled-georgia-2.sql
```

Run the four seed lines in a second terminal while `local run` is up. Then open http://localhost:3000/org/sample. The seed files hold a 4,540-group slice of Georgia and 7,306 cancelled Georgia groups. The second opinion needs Amazon Bedrock access in your AWS account. Everything else runs locally.

Without Docker: `npm ci && npm run check` runs types, lint and the unit tests, and `npm run check:live` runs the six tries against the live site.

## Each service, and the one job it does

| Service | The job it does here |
|---|---|
| AWS Amplify Hosting (Gen 3) | Runs the Next.js site and its API on two copies: preview for testing, production for visitors |
| Amplify managed Postgres | Holds every group's card. Two triggers refuse any stored answer or date that differs from the rule. All 24 tables have row level security and no grant to the browser |
| Amazon Bedrock, with Guardrails | Explains a card: one model argues each side, a second referees, and code checks every claim. It also writes the note for the next treasurer |
| AWS KMS | Signs a card so a printed or forwarded copy can be checked in the browser |
| Amazon SNS and EventBridge Scheduler | Send the email reminders before the last day. SNS holds the address, so the database stores none |
| AWS Lambda and EventBridge Scheduler | Check the IRS posting dates every Monday and rebuild the data when a file is newer |
| Amazon CloudWatch and AWS CloudFormation | Six alarms and the figures on the Status page |
| Amplify environment roles and secrets | One least-privilege IAM role per copy. No AWS key is stored in code |
| GitHub Actions | Tests the code on each push and the production site every day |
| AWS Agent Toolkit | The Amplify skill, used by the coding agent to set up, migrate and deploy ([proof](docs/AMPLIFY-SKILL.md)) |

**How the database holds the answer.** A trigger works the rule out again on every write and refuses a row that differs. The browser role has no grant on any table. The honest limit: the site connects as the database owner, so the rule itself changes only through a migration in this public repository.

## What is new here

Third Strike is not the first tool to count missed filings.

- The IRS published a list of groups at risk once, in June 2010, and its [questions and answers](https://www.irs.gov/pub/irs-tege/auto_rev_faqs.pdf) say it will not publish another.
- [990.tax](https://990.tax/tools/revoked) shows, by EIN, which of the last three years are missing from IRS records.
- [File 990 Enterprise](https://www.file990.org/enterprise) sells an at-risk filter to national bodies.

What we did not find free and public, and what Third Strike adds: the worked-out last day for a named group, a school district's groups gathered from ZIP codes, and the things one volunteer hands to the next (a calendar file, a printed card, an email reminder, a handover note).

## Known limits

- **No treasurer has used it yet.** The figures above are back-tests and counts from public files. A pilot with 47 Georgia groups is sealed and its notes have not been sent ([docs/RULES.md](docs/RULES.md#the-outreach-pilot)).
- **IRS files run a few weeks behind.** A group can have filed after the file we read. Cards close to the file date say so. The master file loaded today is dated December 8, 2026, and the e-Postcard list December 24. When a form first shows up after a group's last day, the files do not say when it was sent, so the card asks the treasurer.
- **Only Georgia is loaded in full.** Elsewhere the site holds school groups, youth leagues and groups close to their date.
- **Spanish awaits a native reader's review.**
- **Three pieces are built or prepared, and none has run on a real release or a real list.** [The promotion gate](docs/PROMOTION-GATE.md) is built and unit-tested, and it has never run on a release, so every deploy still goes live at once. [The monthly file as a pull request](docs/MONTHLY-FILE-AS-PULL-REQUEST.md) is prepared (a script and tests) and has never been used. The name reader on Check a list is built behind a flag that is off, and it has no measured result.

## More

- [docs/RULES.md](docs/RULES.md): the rules, every measured result, the sources
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the picture, each service in full, every page
- [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md): speed, errors, load, cost
- [docs/TESTING.md](docs/TESTING.md): every test, what is not tested, where to look by judging criterion
- [docs/found-and-fixed.md](docs/found-and-fixed.md): every fault found on the live site, with its fix
- [docs/RELEASE.md](docs/RELEASE.md): how a new IRS file goes live
- [SECURITY.md](SECURITY.md): each risk, its control, its test
- [docs/guides/README.md](docs/guides/README.md): guides for a treasurer, a district office and a developer
- [docs/agent-log.md](docs/agent-log.md), [docs/debate-eval.md](docs/debate-eval.md): build log, AI test write-up

## Licence

Code under the [MIT licence](LICENSE). Data: public IRS files. Credits: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#licence-and-credits).

Third Strike explains public IRS rules. The IRS makes every decision. For advice about your own group, ask a tax professional or the IRS.
