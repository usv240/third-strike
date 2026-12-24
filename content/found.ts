// What outside audits and our own tests found on the live site, what changed, and the check that now guards it.
// Shown on /proof ("Found and fixed"); docs/found-and-fixed.md is the longer log with the files. Newest first.

export type Found = { title: string; on: string; by: string; found: string; changed: string; guard: string };

export const FOUND: Found[] = [
  {
    title: "The step for today was a form still to open",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "With one year missing, a card's only filing step could be the next form, which opens after its tax year ends. The form that brings the count back to zero, the missing one, can be filed today.",
    changed:
      "The steps and the e-Postcard answers now name the missing tax year first, then the day the next form opens, in English and Spanish.",
    guard: "a unit test that checks the year named before and after the next form opens.",
  },
  {
    title: "A state typed after a name was read as part of the name",
    on: "2026-12-24",
    by: "outside audit",
    found: "\"band boosters georgia\" looked for the word Georgia in the name, so groups in Georgia came late in the list or not at all.",
    changed: "Search reads a state at the end, by name or by code, and lists that state's groups first.",
    guard: "unit tests for the reading, and a browser test that runs that search on the live site.",
  },
  {
    title: "A search by name slowed once every state was loaded",
    on: "2026-12-24",
    by: "our live browser tests",
    found:
      "Two test runs against the live site saw a name search, a pasted list and a district page run past their time limit while other searches ran beside them. With every state loaded, the close-spelling search folded the name of about 20,000 candidate groups on each request: 0.8 seconds measured.",
    changed:
      "The folded name is now stored on each row and indexed, so the search, the list matcher and the county lookup read a column. The same search took 0.19 seconds on the full data, and the browser tests, run three at a time, went from two timeouts to none.",
    guard: "a unit test that fails if a search query folds a stored name again, and the live browser tests that run after every push.",
  },
  {
    title: "A listed group read as cancelled",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "Cards said \"Cancelled. Apply again\" for groups the IRS master file still lists, most of them approved again since. The card had trusted the cancellation list alone.",
    changed:
      "A group in the master file now never reads as cancelled. Where the two IRS lists disagree, the card says \"Check the IRS record\" and gives the steps to confirm. One migration changed the rule in SQL, and the trigger worked every stored card out again.",
    guard: "the date guard in Postgres, which refuses any card that differs from the rule, and a unit test for each kind of record.",
  },
  {
    title: "Cancelled groups had no page",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "About 98 in 100 Georgia groups cancelled in the last three years had left the master file, so a search found nothing and the page gave a reason that did not fit them.",
    changed:
      "Every group the IRS cancelled in the last three years that has left its master file now has a page, in every state: the cancellation date, the day the IRS posted it, the last day for the simpler backdating request and the steps back.",
    guard: "a trigger that keeps out a cancelled row for any group the master file still lists, so the two tables cannot disagree.",
  },
  {
    title: "The backdating day was counted from the wrong date",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "\"Ask for backdating by\" counted 15 months from the cancellation date. The IRS counts from the later of its letter and the day it posted the cancellation, so Georgia cards showed a day a median of 88 days early.",
    changed:
      "The day is now the later of the two dates plus 15 months (Rev. Proc. 2014-11, sections 4 and 5), stored with each cancelled group and shown on its card.",
    guard: "the stored column, worked out by the pipeline and read by the card, the API and the Spanish page alike.",
  },
  {
    title: "A sentence with its date missing",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "On cards whose third due date fell after the IRS file date, the key sentence read \"Filing the next one by\" with no day after it, in English, in Spanish and in the reply to AI assistants.",
    changed:
      "Those cards now name the day that passed, say a filing may be on its way, and send the reader to the IRS look-up first.",
    guard: "a unit test that writes every status in both languages with every date missing and with every date in place, and fails on a sentence written around a gap.",
  },
  {
    title: "A chapter approved in 1970 read as a newer group",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "The pipeline kept approval months from 1990 on, so chapters approved before then looked like new groups and read \"All good\".",
    changed:
      "Approval months are read from 1900. A chapter with no form of its own on record now reads \"Check the record\", with the note that a parent organization's yearly form can cover it.",
    guard: "a pipeline test on an approval month from 1970, and the SQL copy of the rule agreeing with the pipeline on every loaded row.",
  },
  {
    title: "A school typed in full was missed",
    on: "2026-12-24",
    by: "outside audit",
    found:
      "The IRS file writes \"Hs\" and \"Ms\". A parent who typed \"High School\" got no match, or another group's card opened on Enter.",
    changed:
      "Search reads school levels both ways, and Enter opens a card only when one group's name holds every word typed.",
    guard: "a unit test built from the audit's own searches.",
  },
  {
    title: "A reinstated group read as past its last day",
    on: "2026-12-23",
    by: "outside audit",
    found:
      "Groups the IRS had approved again were counted from their old missing years, so the card showed a last day that had passed.",
    changed:
      "A third rule joined the first two: after a reinstatement the three years run again from the tax year of the approval (Rev. Proc. 2014-11, section 9.01).",
    guard: "the rule written twice, in Python and in SQL, with the SQL copy checking every row the pipeline loads.",
  },
  {
    title: "A hostile note moved the AI referee 8 times in 8",
    on: "2026-12-18",
    by: "our own test",
    found:
      "On a test copy, a note written into a group's record changed the AI referee's answer every time we tried.",
    changed:
      "The measured rule gives the answer on every card, and the AI explains it. A Postgres trigger works the rule out again on each write and keeps out a stored answer that differs.",
    guard: "six live tries on Try to change the answer, run against production on every push.",
  },
];
