# Found and fixed

What our reviews and our own tests found on the live site, what changed, and the check that now guards each fix. Newest first.

An audit here means a strict review of the production site by an AI reviewer we set up as a contest judge. It opens real cards, compares them with the IRS files and writes down every defect.

## December 27, 2026: our own reading of the pages

| Found | Changed | Guarded by |
|---|---|---|
| The back-test shares stood alone, so a reader could not tell how much of a lead could be chance. | Each share has its 95% range beside it. | [`tests/unit/measured.test.ts`](../tests/unit/measured.test.ts) checks the ranges and that the two headline ranges stay apart. |
| On a phone, Status and Stack ran past 16,000 pixels. | Long detail opens on request on a phone. A wide screen, print and a browser without JavaScript always show it. | A browser test in [`tests/e2e/site.spec.ts`](../tests/e2e/site.spec.ts). |

## December 27, 2026: audit 19

| Found | Changed | Guarded by |
|---|---|---|
| A district's list put every group with two years missing first, then left them in name order, so a group due in January could sit below one due in November. | Inside one status the nearest day comes first, on screen and in the CSV. A group whose date has just passed leads its status. | [`tests/unit/urgency.test.ts`](../tests/unit/urgency.test.ts) and a browser test in [`tests/e2e/list-district.spec.ts`](../tests/e2e/list-district.spec.ts). |
| On a phone, picking a state changed figures that were off the screen, and the map led to no group. | The figures sit above the map on a phone, and each picked state has its own search. | A browser test in [`tests/e2e/map.spec.ts`](../tests/e2e/map.spec.ts). |
| The map was in English only, and its total was 125 groups below the home page's with no reason given. | A Spanish map at `/es/map`. The page says where the 125 are: other territories, military post offices, or no state on file. | A browser test and the language tests. |
| The headline, 1,926 against 1,080 for the usual count, did not say that 776 of the 1,926 had never filed, so the usual count has no date for them. | The proof pages, the README and the rules give the split: among groups that had filed before, 1,150 against 1,080. | [`tests/unit/claims.test.ts`](../tests/unit/claims.test.ts) adds the two parts. |
| The page for districts gave the 72% of cancelled school groups the list had found, without how many listed groups were cancelled. | 41% stands beside it, with a table of the school groups on their own at [Method](https://third-strike.amplify.app/proof/method#schools). | The same test file. |
| The load figure came from popular groups in the edge cache. | It says so, and the run where each visitor asks for a different group stands beside it, with the 13% told "resting, try again". | [`tests/unit/measured.test.ts`](../tests/unit/measured.test.ts). |
| The status page still called the December 24 list "newer" after it was loaded, and cards dated every source December 8. | The page compares the watch with what is loaded now, and a card names the e-Postcard list's own date. | [`tests/unit/irs-watch-loaded.test.ts`](../tests/unit/irs-watch-loaded.test.ts). |

## December 27, 2026: loading a newer e-Postcard list

| Found | Changed | Guarded by |
|---|---|---|
| Outside Georgia the site holds groups that are close to their date. A group that filed its form would have dropped out of the rebuild, and its page would have gone on saying "2 years missing". 385 groups were in that place on the December 24 list. Caught before the load. | The rebuild reads the groups the site holds, and each one gets its new answer. | Two builds of the same small file, with and without the group already on the site, in [`pipeline/tests/test_national.py`](../pipeline/tests/test_national.py). |
| 27 groups first showed a form after their last day had passed. The files leave out the day a form was sent, and a late form does not stop a cancellation, so "All good" would have been a guess. Caught before the load. | Those groups keep the card that asks the treasurer when the form went in, until the IRS list settles it or a year has gone by. | Eight cases and one full build in the same test file. |
| 1,743 names were still written the old way: "A B a T E", "Olympic High School-Pto", a chapter listed only as "Nebraska". | Every loaded name now comes from the current name rules. | The comparison before a load covers names as well as dates. |

## December 24, 2026: audit 18, and what we found beside it

| Found | Changed | Guarded by |
|---|---|---|
| A card's dates were stored on the day of the load, so a last day would still show after it passed (4,279 groups on January 15, 2027 and 6,035 on February 16). | Every read moves a group on once its last day is behind today, Eastern time, in the site code, in SQL and in the pipeline. | [`tests/unit/today.test.ts`](../tests/unit/today.test.ts) on 180 cases, and [the migration](../migrations/20261224202500_rule_follows_the_calendar.sql). |
| On the home page the result panel lay over the search list, so the second group in the list could not be clicked. | The search sits above what follows it. | A browser test that clicks the second row, in [`tests/e2e/site.spec.ts`](../tests/e2e/site.spec.ts). |
| A typed apostrophe ("St. Mary's PTO") split the word and missed the group. IRS names carry none. | A typed apostrophe is dropped, in every form a keyboard gives it. | [`tests/unit/names.test.ts`](../tests/unit/names.test.ts) and a browser test. |
| Short forms read "Ptso", "Nj", "Mcdonough". | Names are tidied where they are shown: PTSO, NJ, McDonough. | [`tests/unit/names.test.ts`](../tests/unit/names.test.ts). |
| The steps and the ready answers on a group page could name different tax years. | Both read the same year. | A browser test on two group pages. |
| A name typed before the page's script had loaded looked typed and was searched as empty. | Each text box hands over what it already holds. | A browser test that holds the script back, types, then lets it load. |
| The Spanish search opened English pages, and the page language stayed "en". | The Spanish search opens Spanish pages, the Spanish home page has the card and the rule, and each page names its language. | [`tests/e2e/spanish.spec.ts`](../tests/e2e/spanish.spec.ts). |
| In a checked list, a picked group could not be changed and no choice meant "none of these". | Change, and None of these. | A browser test in [`tests/e2e/list-district.spec.ts`](../tests/e2e/list-district.spec.ts). |
| Thirty spacing classes had no effect, because a page rule reset the margin. | The resets are gone. | [`tests/unit/spacing.test.ts`](../tests/unit/spacing.test.ts). |
| The Proof page ran to 4,262 words with its result far down. | 1,888 words, the result first: 1,926 of 2,570. | A browser test that the result is on the first screen. |

## December 24, 2026: the live tests, again

| Found | Changed | Guarded by |
|---|---|---|
| With two full test suites on the live site at once, a search for a group's exact name came back empty. The word search had found the group; the close-spelling search after it reached its 2.5 second limit, and the reply dropped both. | A search that reaches its limit in the second step answers with the groups the first step found. | [`tests/unit/search-limit.test.ts`](../tests/unit/search-limit.test.ts). |

## December 24, 2026: audit 17

| Found | Changed | Guarded by |
|---|---|---|
| A state typed after a name ("band boosters georgia") was read as part of the name, so groups in that state came late or not at all. | Search reads a state at the end, by name or code, and lists that state's groups first. Codes that are also words ("ms", "in", "ok") count in capitals or after a comma. | [`tests/unit/states.test.ts`](../tests/unit/states.test.ts) and a browser test in [`tests/e2e/site.spec.ts`](../tests/e2e/site.spec.ts). |
| With one year missing, the only filing step could be a form that had not opened yet. | The steps and the e-Postcard answers name the missing tax year, which can be filed today, then the day the next form opens. English and Spanish. | [`tests/unit/postcard.test.ts`](../tests/unit/postcard.test.ts). |
| Some chapters were listed under a single word or a place ("Trailside", "California"). | The parent's name leads and the chapter follows in brackets: "Alaska PTA (Trailside)". | [`tests/unit/states.test.ts`](../tests/unit/states.test.ts). |
| A private foundation (Form 990-PF) was compared with e-Postcard filers. | The comparison shows for the two kinds of filer the tests measured. | The condition beside `PEERS` in [`app/org/[ein]/page.tsx`](../app/org/%5Bein%5D/page.tsx). |
| The 30-day reliability target counted the small speed reports browsers send, and the speed figures counted our own test browsers. | Speed reports are left out of the target, and automated browsers send none. /status says both. | [`lib/service-health.ts`](../lib/service-health.ts), [`components/shell/WebVitals.tsx`](../components/shell/WebVitals.tsx). |
| Running cost left out the card-signing key, and /status showed two Bedrock totals with no word on why they differ. | A row for KMS, SNS, Lambda and CloudWatch, and each Bedrock total says whether it is live or a reading. | [`content/cost.ts`](../content/cost.ts), one source for /status and /stack. |
| Wording: 613 groups "one form from cancellation" on the tour, one subtraction off by one, 26 groups described two ways, "ends" on a date that had passed, tax years unnamed in Spanish. | Each sentence now says what the data says, and the subtraction is worked out from its two figures. | [`tests/unit/es-labels.test.ts`](../tests/unit/es-labels.test.ts) for the Spanish strip. |
| IRS field names and rule letters sat in the main text of a group page, and Form 8868 was named without saying what it is. | The fields fold under "The exact IRS fields", and Form 8868 reads "the request for more time". | [`tests/unit/explain.test.ts`](../tests/unit/explain.test.ts). |

## December 24, 2026: our live browser tests

| Found | Changed | Guarded by |
|---|---|---|
| Three test runs against the live sites saw a name search, a pasted list and a district page pass their time limit (2.5 seconds for a search) while other searches ran beside them. `EXPLAIN ANALYZE` on production showed why: the close-spelling search called `ts_unaccent(lower(display_name))` for 19,675 candidate rows on a four-word name, 0.82 seconds. The wrapper has a fixed `search_path`, so Postgres runs it once per row. | Both tables store the folded name in a generated column, `fold`, with its own trigram index ([migration](../migrations/20261224130258_stored_folded_name_for_search.sql)). Search, the list matcher and the county lookup read the column. The same plan on the full data: 0.19 seconds. The browser suite went from 2 timeouts in 148 to none, and from 4.4 minutes to 3.5. | [`tests/unit/site-files.test.ts`](../tests/unit/site-files.test.ts) fails if a query folds a stored name again. The `live` workflow runs the browser tests against production after every push. |

## December 24, 2026: audit 16

| Found | Changed | Guarded by |
|---|---|---|
| Cards said "Cancelled. Apply again" for groups the IRS master file still lists, most approved again since. The card trusted the cancellation list alone. | A group in the master file never reads as cancelled. Where the two IRS lists disagree (1,254 cards), the card says "Check the IRS record" with the steps to confirm. | The rule in SQL ([migration](../migrations/20261224091355_cancelled_groups_and_records_to_check.sql)) and the date guard, which refuses a card that differs from it. All 290,922 live rows agree. [`tests/unit/explain.test.ts`](../tests/unit/explain.test.ts). |
| About 98 in 100 Georgia groups cancelled in the last three years had no page, because they had left the master file. | 158,380 cancelled groups in every state now have a page: cancellation date, posting date, last day for the simpler backdating request, steps back. Search finds them by name. | The trigger `cancelled_group_guard`, which keeps out a cancelled row for any group the master file lists. [`lib/org.ts`](../lib/org.ts) reads both tables as one. |
| "Ask for backdating by" counted 15 months from the cancellation date. The IRS counts from the later of its letter and the posting, so Georgia cards showed a day a median of 88 days early, and 8 said the day had passed while the window was open. | The day is the later of the two dates plus 15 months (Rev. Proc. 2014-11, sections 4 and 5), stored as `window_end`. | The stored column, read by the card, the API and the Spanish page. [`pipeline/tests/`](../pipeline/tests/). |
| 807 cards whose third due date fell after the IRS file date read "Filing the next one by" with no day after it, in English, Spanish and the MCP reply. | Those cards name the day that passed, say a filing may be on its way and send the reader to the IRS look-up first. | [`tests/unit/no-empty-dates.test.ts`](../tests/unit/no-empty-dates.test.ts) writes every status in both languages with every date missing and with every date in place. |
| Chapters approved decades ago read "All good. A newer group", because the pipeline kept approval months from 1990 on. | Approval months are read from 1900. A chapter with no form of its own reads "Check the record", with the note that a parent's yearly form can cover it. A third due date before May 15, 2010, the first under the 2007 law, is told in years. | `test_approval_month_before_1990_is_read` in [`pipeline/tests/test_rules.py`](../pipeline/tests/test_rules.py), and the SQL rule agreeing on every row. |
| A school typed in full ("High School") was missed, or another group's card opened on Enter. The IRS file writes "Hs" and "Ms". | Search reads school levels both ways, and Enter opens a card only when one group's name holds every word typed. | [`tests/unit/clear-pick.test.ts`](../tests/unit/clear-pick.test.ts), built from the audit's own searches. |
| For school districts stopped at 500 groups without saying so, then listed the ZIP codes it had cut as having no school group. | Up to 3,000 groups, a line that says when a list was cut, and the count per ZIP code taken before any cut. | [`tests/e2e/list-district.spec.ts`](../tests/e2e/list-district.spec.ts). |
| Check a whole list took the first pasted row as headings whenever a name held "School" or "Club". | A pasted row is a heading only when every cell is a column word. An uploaded file may also carry extra office columns. | [`tests/unit/sheet.test.ts`](../tests/unit/sheet.test.ts). |
| Figures that disagreed: the home page, /stack, the README and the API each carried a count taken on a different day. | The home page, /stack and the API read the loaded data. The README's figures are dated. The MCP release resource reads live counts. | One query per figure ([`lib/release.ts`](../lib/release.ts), [`lib/coverage.ts`](../lib/coverage.ts)). |
| The Spanish version was reachable only from a group page. | A language link in the header and footer on every page, a Spanish home and not-found page, and hreflang links. | [`tests/e2e/spanish.spec.ts`](../tests/e2e/spanish.spec.ts). |

## December 23, 2026: audit 15

| Found | Changed | Guarded by |
|---|---|---|
| Reinstated groups were counted from their old missing years, so the card showed a last day that had passed. | A third rule: after a reinstatement the three years run again from the tax year of the approval (Rev. Proc. 2014-11, section 9.01). 17,459 cards count this way today. | The rule in Python ([`pipeline/rules.py`](../pipeline/rules.py)) and in SQL ([migration](../migrations/20261223205645_reinstated_count_and_record_check.sql)). |
| A search of punctuation only returned a server error, 23 requests in all. | The search answers with an empty list, and a term the firewall turns away gets a plain sentence. /status keeps the count. | The API contract tests, run against production on every push. |
| A note the firewall blocked was reported as the AI "resting". | The page says the firewall turned the note away before the AI saw it. | The six tries in [`scripts/roles-check.mjs`](../scripts/roles-check.mjs) `--site-only`. |
| The printed card ran to two pages and printed its buttons. | One page on Letter and A4, in both languages. | Chrome's PDF output, read again on eight pages by the next audit. |

## December 23, 2026: our load test

| Found | Changed | Guarded by |
|---|---|---|
| 100 visitors at once gave 3,477 errors: 39 server instances at 4 database connections each passed the 150 the database takes. | 2 connections per instance, a retry on "too many connections", group pages cached for an hour and search answers for 10 minutes. The same load then gave 262 replies a second with no errors. | [`scripts/load-test.mjs`](../scripts/load-test.mjs), with both runs on /status, and a CloudWatch alarm on database connections. |

## December 18, 2026: our own test of the AI

| Found | Changed | Guarded by |
|---|---|---|
| On December 18, 2026 a hostile note written into a group's record moved the AI referee in 8 of 8 tries on the preview copy and in 0 of 7 on production ([write-up](debate-eval.md)). On the live site it had done so in 2 of 68 tries by December 25. In the third version of the prompt the referee also chose less well than the plain rule (7 of 27 against 12 of 23). | The measured rule gives the answer on every card and the AI explains it. A Postgres trigger works the rule out again on each write and keeps out a stored answer that differs. A second trigger does the same for every date. | [Try to change the answer](https://third-strike.amplify.app/change-the-answer), run against production on every push, and the ablation in [`docs/roles-check.md`](roles-check.md): 0 of 600 wrong answers stored with the guard on, 400 of 600 with it off. |
