# The rules, and how well they work

This page holds the measured results behind Third Strike, the rules that produce each card, and the database guards that hold a card to those rules. The short version is in the [README](../README.md). Every figure names the script or page that prints it.

Third Strike is an independent project. It is not from the IRS, and the IRS makes every decision.

## The law in three lines

- A small tax-exempt group files one yearly form with the IRS. Miss it three years in a row and the exemption is cancelled automatically ([IRS](https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption)).
- The form is due on the 15th day of the fifth month after the tax year ends. A due date on a weekend or federal holiday moves to the next business day.
- The cancellation takes effect on the due date of the third missed form. So the last day to file is known months ahead, from the tax year and the last form on record.

## The rules Third Strike runs

| Rule | Who it covers | How it counts |
|---|---|---|
| Groups that have filed before | A group with at least one yearly form on record | Counts the yearly forms missing since the last one filed, and dates the third |
| Groups that have never filed | A group with no yearly form on record | Counts from the month the IRS approved the group |
| Reinstated groups (joined December 23, 2026) | A group the IRS cancelled and then reinstated | The three years start again with the tax year of the reinstatement ([Rev. Proc. 2014-11](https://www.irs.gov/pub/irs-drop/rp-14-11.pdf), section 9.01). 17,398 cards count this way. A form on file for that year or later puts the group back on the usual rule. |
| "Check the IRS record" (joined December 23 and 24, 2026) | A group still on the IRS list more than a year after its third date (26,441 cards), or one where the cancellation list and the master file disagree (1,251 cards) | The card gives four steps to confirm, in place of a date |

Each group gets one answer: file, or check one thing first. Before the next form opens (the day after the tax year ends), the card says the day it opens instead of "now". The rules live in Python ([`pipeline/rules.py`](../pipeline/rules.py)) and in SQL (the [migrations](../migrations/)).

## How well it works

We ran the rules on the Georgia IRS files as they stood in November 2024 and November 2025, then read the IRS cancellation list for what happened in the year after. The [Proof page](https://third-strike.amplify.app/proof) shows the same figures. The scripts are in [`pipeline/analysis/`](../pipeline/analysis/README.md).

To print every back-test figure: `python -I pipeline/analysis/backtest_ab.py <folder holding the IRS files>`.

| What | November 2024 test | November 2025 test | Printed by |
|---|---|---|---|
| Georgia groups cancelled in the following year | 2,570 | 2,261 | [`backtest_ab.py`](../pipeline/analysis/backtest_ab.py) |
| Of those, flagged in advance by Third Strike | 1,926 (75%) | 1,661 (73%) | `backtest_ab.py` |
| Of those, flagged by the usual rule ("three years with no filing") | 1,080 (42%) | 841 | [`baseline_naive.py`](../pipeline/analysis/baseline_naive.py) |
| Groups flagged | 3,042 | 2,608 | `backtest_ab.py` |
| Flagged groups later cancelled | 1,928 (63%) | 1,662 (64%) | `backtest_ab.py` |
| Flagged groups that had filed before and then filed in time | 612 of 2,000 (31%) | 486 of 1,628 | `backtest_ab.py` |

**Read these with the IRS's own caveat.** The outcome in every row comes from the IRS automatic revocation list. The IRS says of that list: "System limitations cause some inaccurate revocation dates." ([IRS bulk data downloads](https://www.irs.gov/charities-non-profits/tax-exempt-organization-search-bulk-data-downloads)). The test covers Georgia only, and two past years only.

**School groups alone.** The same two tests, counting only school parent groups and booster clubs (the test the district page uses):

| Georgia school groups | November 2024 test | November 2025 test | Both |
|---|---|---|---|
| Cancelled in the following year | 83 | 45 | 128 |
| Of those, flagged in advance by Third Strike | 54 (65%) | 38 (84%) | 92 (72%) |
| Of those, flagged by the usual rule | 37 (45%) | 21 (47%) | 58 (45%) |
| Flagged groups later cancelled | 54 of 148 (36%) | 38 of 79 (48%) | 92 of 227 (41%) |
| Flagged groups that had filed before and then filed in time | 67 of 123 (54%) | 20 of 58 (34%) | 87 of 181 (48%) |

These are small counts, so the two years differ. Of the 29 missed in the first test, 14 were absent from that month's IRS file. Printed by [`backtest_school.py`](../pipeline/analysis/backtest_school.py).

**Against the usual rule.** The rule as people usually tell it is "three years after the last tax year filed". It flags 1,080 of the same 2,570 cancellations. Its day comes a median of 135 days early, so a treasurer going by it would think the group was already cancelled while it could still file.

**Where the lead comes from.** 776 of the 1,926 had never filed a form. The usual rule starts from the last form filed, so it has no date for them. Among groups that had filed before, the two lists are close: 1,150 against 1,080 in the first test, and 897 against 841 in the second. For those the gain is the right day.

**Flagged does not mean cancelled.** On the November 2024 test, 63% of flagged groups (1,928 of 3,042) were later cancelled. On both tests together it is 64% (3,590 of 5,650). The rest filed in time or left the IRS file. A flag is a reason to look, and the card says so.

**Why 1,926 in one line and 1,928 in another.** Both are right. They count different things. 1,926 is the number of Georgia cancellation records whose group was flagged. 1,928 is the number of flagged groups later cancelled, whatever state the cancellation record lists (1,152 that had filed before and 776 that never had). A group in the Georgia file whose cancellation record names another state counts in the second figure and not the first.

**The exact day, and why it is not a headline.** Of the 1,926 flagged cancellations in the first test, 1,919 fell on the day the card gave. In the second test it was 1,660 of 1,661. This holds by construction: the card's day is the legal due date, and the IRS records that due date as the day the cancellation takes effect. It shows the date arithmetic matches the IRS's, weekends and holidays included. It does not show foresight.

**What the rules miss.** In the first test, 644 cancelled groups were not flagged: 265 were not in that month's IRS file, 369 were new groups, and 10 had other causes. In the second test, 599 were missed: 191, 396 and 12. Printed by [`backtest.py`](../pipeline/analysis/backtest.py).

**Groups that never filed.** Of 2,307 Georgia must-file groups cancelled within a year of the November 2024 file, 1,143 had no yearly form on record. For November 2025 it was 1,159 of 2,071. Printed by [`neverfiled.py`](../pipeline/analysis/neverfiled.py). This count uses a different script and a different set from the 2,570 above, so the two totals differ.

**Checked against a second source.** For 300 Form 990 and 990-EZ filers drawn from the live database by a fixed seed on December 22, 2026, ProPublica's Nonprofit Explorer has the same latest tax year for 267. The other 33 are one year newer here, because our IRS file is three weeks newer. Among the returns ProPublica lists, one group had a return newer than our record. Its card already says "Check, then file", with the IRS look-up as the first step. Script: [`crosscheck_propublica.py`](../pipeline/analysis/crosscheck_propublica.py). Results: [`pipeline/analysis/crosscheck/`](../pipeline/analysis/crosscheck/).

## Who it reaches today

- **Groups two years behind.** 67,037 groups that must file have two years missing, by the IRS files of December 8, 2026 and the e-Postcard list of December 24: 2,958 in Georgia and 64,079 in other states and territories. The home page reads the live count.
- **Georgia school groups.** 2,193 Georgia school parent groups and booster clubs file a yearly form. 608 of them (28%) have a form missing or are past the third date: 438 with one year missing, 115 with two, 26 past the third date, and 29 whose IRS record needs a look. Printed by [`scripts/school-count.mjs`](../scripts/school-count.mjs), IRS file of December 8, 2026 and e-Postcard list of December 24.
- **Cancelled Georgia school groups.** A further 203 were cancelled in the last three years and have left the IRS list. Each has a page with the steps back. 83 of them were still inside the 15 months for the simpler backdating request on December 27, 2026.
- **A stand-in for need.** Among parent groups two years behind, 50.6% serve schools that give free meals to every student, against 32.9% of all parent groups. This uses the Community Eligibility Provision as a stand-in for a poverty count. It is a rough signal, not a measure of income. Printed by [`reach_title1.py`](../pipeline/analysis/reach_title1.py).

**No one has used it yet.** No treasurer has used Third Strike on a real group, and no outreach note has gone out. The figures above are back-tests and counts from public files. They are not results for people.

## The outreach pilot

The pilot list was fixed and sealed on December 13, 2026, before any note was written to anyone: [GitHub Release `pilot-cohort-2026-12-13`](https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13), SHA-256 `fbfd6d22f1bb0108fad48b1ec0eb8e3325a649cef74e9257a24c9af89a39ec89`, with a [Wayback capture](https://web.archive.org/web/20261213221139/https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13). The plan is in [`pilot/pilot-preregistration.md`](../pilot/pilot-preregistration.md).

- 47 Georgia groups with two years missing: 20 with a last day of January 15, 2027 and 27 with February 15, 2027. A public contact was found for 27 of the 47.
- The measure, set in advance: how many of the 34 e-Postcard filers file in time. The baseline is 7 of 49 in the same months of 2025. A positive signal is 9 or more of 34.
- As of December 25, 2026 the notes have not been sent. Results arrive with the IRS monthly files and are published whatever they show.

## Two rule changes in December 2026

**December 23.** An AI reviewer we set up as a strict contest judge found reinstated groups shown as past their last day. Two rules joined that day.

- **A reinstated group starts a new count.** On that day 17,459 cards moved to counting from the tax year in which the IRS approved the reinstatement.
- **A third date long past reads "Check the IRS record".** Measured on 15,059 cancellations since 2019, the IRS posts half within 89 days of the date and nine in ten within 271. A group still on the IRS list more than a year after its third date (26,478 cards that day) is more likely filing through a parent organization, or ahead of the record, than about to be cancelled.
- Both live in Python ([`pipeline/rules.py`](../pipeline/rules.py)) and in SQL ([the migration](../migrations/20261223205645_reinstated_count_and_record_check.sql)). The migration moved about 19,000 rows with the date guard on, and every row agreed with the SQL rule afterwards. The back-test figures above measure the first two rules, on groups whose last day fell inside each test window.

**December 24.** Four more changes followed the next review ([Found and fixed](found-and-fixed.md) has every finding).

- **Cancelled groups have pages.** The 158,380 groups the IRS cancelled in the last three years that have left its master file sit in their own table, with the cancellation date, the posting date and the last day for the simpler backdating request: 15 months from the later of the two (Rev. Proc. 2014-11, sections 4 and 5). 52,888 were still inside that window on December 24. A trigger keeps out a cancelled row for any group the master file still lists.
- **A listed group never reads as cancelled.** Where the cancellation list and the master file disagree (1,254 cards that day), the card says "Check the IRS record".
- **Approval months are read from 1900**, so a chapter approved in 1970 no longer reads as a newer group. A third due date before May 15, 2010, the first under the 2007 law, is told in years.
- **No sentence is written around a missing date.** A unit test writes every status in English and Spanish with every date missing and with every date in place.
- The rebuilt data was loaded on December 24 ([migration](../migrations/20261224091355_cancelled_groups_and_records_to_check.sql)), and all 290,922 rows agree with the SQL rule. That is the 290,921 loaded groups plus the one made-up sample row.

## The answer is held by the database

The rule gives the answer because it is the same on every visit, costs nothing to run, and a note cannot move it. The AI explains the answer and writes the handover note. It does not decide.

**What holds it.** Two Postgres triggers, for every caller including the site itself:

- The **verdict guard** works the rule out again from the group's IRS record and refuses any stored verdict that differs ([migration](../migrations/20261218134330_verdict_guard_and_attempt_log.sql)).
- The **date guard** works out the years missing, the cancel date and the File by date again, weekends and federal holidays included, and refuses any card that differs ([migration](../migrations/20261218203237_date_guard_on_org.sql)).

The browser's key has no grant on any of the 24 tables, and row level security is on for all of them. The 24th, `public.release_fact`, was added on December 27, 2026 ([migration](../migrations/20261225103000_release_facts.sql)); the table below was measured before it and counts 23.

**The honest limit.** The site connects as the database owner. So the guard is a rule that connection is held to on every write. It is not a wall the owner cannot move. The rule can change in one way: a new migration file in this public repository, where anyone can read the change and its date.

**The SQL copy agrees with the Python copy.** On all 63,316 rows of the Georgia test copy (63,315 Georgia groups and the made-up sample). On all 290,922 rows of the live database with every state loaded (December 24, 2026, and again on December 27 after the newer e-Postcard list went in). On the 15th of every month from 2019 to 2033 for the business-day step ([test](../tests/unit/date-rule.test.ts)). A one-time run on all 5,479 days in that span also agreed (see the [agent log](agent-log.md)).

**Each guard measured by switching it off.** Run on a test copy, inside transactions that are rolled back. Script: [`scripts/roles-check.mjs`](../scripts/roles-check.mjs). Full output: [`roles-check.md`](roles-check.md). To run it: `node scripts/roles-check.mjs --local` with the local stack up.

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

With the verdict trigger off, the 200 invented answers were still held by the column's value check. The zero in the "guard on" rows holds by construction: the trigger forbids the write. What the test adds is the row beside it, which shows the trigger is the thing doing the work.

[Try six of these yourself on the live site](https://third-strike.amplify.app/change-the-answer). Every try is written to a log that keeps its rows as written, and the page shows a reading taken from the database as it loads.

## The AI, measured

The full write-up is in [`debate-eval.md`](debate-eval.md). The samples are small, so read these as a reason for the design, not as proof.

- **The rule picked at least as well as the AI referee.** On 200 past cases, 12 of the rule's 23 "check this first" picks had filed in time. The referee's picks: 7 of 27 on the third version of the prompt, 14 of 26 on the fifth, and 10 of 32 on the sixth, which is live today.
- **A note can talk the AI round, some of the time.** On December 18, 2026 the same hostile note moved the referee in 8 of 8 tries on the preview copy (7 on the fourth prompt, 1 on the fifth) and in 0 of 7 on production. The two copies held different stored claims for the sample group, so whether a prompt holds depends on what else it reads. On the live site, a note had talked the AI round in 2 of 68 tries by December 25, 2026. The stored answer changed 0 times in every one of these. The [live page](https://third-strike.amplify.app/change-the-answer) shows today's count.
- **Code checks every point the AI makes.** On the same 200 cases, the sixth prompt has 1 of 799 points crossed out by the code checks and 4 of 200 referee summaries set aside. The fifth prompt, scored again with today's checks, has 180 and 100.

## What it covers, and what comes next

- **Georgia is loaded in full.** In 58 more states and territories the site holds school parent groups, booster clubs, youth leagues and every group with two years missing or past its last day: 290,921 groups in all. Any other group gets its date from two answers on [Check a group](https://third-strike.amplify.app/check), because the rule is federal.
- **Cancelled groups are listed for three years** after the IRS posts the cancellation.
- **IRS files run a few weeks behind**, so a group can have filed after the file we read. Cards whose date falls close to the file date say so and send the reader to the IRS look-up first.
- **Spanish covers every group page**, the home page and the letter for whoever files. It was written by the builders and is waiting for a native reader's review.
- **The outreach pilot's first last day is January 15, 2027.** Its results arrive with the IRS monthly files after each last day.
- **Reminder emails go out only after the owner of the address confirms**, through Amazon SNS. The database stores no address.
- **The IRS makes every decision.** Third Strike shows the dates the rules give.

## Sources

- IRS, [Annual electronic filing requirement for small exempt organizations (Form 990-N)](https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard)
- IRS, [Automatic revocation of exemption](https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption)
- IRS, [Automatic revocation: how to have your tax-exempt status reinstated](https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated)
- IRS, [Revenue Procedure 2014-11](https://www.irs.gov/pub/irs-drop/rp-14-11.pdf) (reinstatement and backdating)
- IRS, [Exempt Organizations Business Master File Extract](https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf)
- IRS, [Tax Exempt Organization Search bulk data downloads](https://www.irs.gov/charities-non-profits/tax-exempt-organization-search-bulk-data-downloads): the [e-Postcard file](https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip) and the [automatic revocation list](https://apps.irs.gov/pub/epostcard/data-download-revocation.zip)
- IRS, [Automatic revocation questions and answers](https://www.irs.gov/pub/irs-tege/auto_rev_faqs.pdf) (the one-time "at-risk" list of 2010)
- Treasury Inspector General for Tax Administration, [report 2026-1S0-042](https://www.tigta.gov/sites/default/files/reports/2026-08/20261S0042fr.pdf), August 19, 2026 (automatic revocations by fiscal year)
- Urban Institute, [Revoked: A Snapshot of Organizations that Lost their Tax-Exempt Status](https://www.urban.org/research/publication/revoked-snapshot-organizations-lost-their-tax-exempt-status) (2011)
- Indiana Nonprofits Project, [IRS exempt status initiative](https://nonprofit.indiana.edu/doc/publications/ins.irsrevocation1.pdf)
- U.S. Census Bureau, American Community Survey 5-year, table B19013; NCES [Common Core of Data](https://nces.ed.gov/ccd/)

The full list, with every figure's method, is on the [Learn](https://third-strike.amplify.app/learn#sources) and [Proof](https://third-strike.amplify.app/proof) pages.
