# Roles check: who can change an answer

Written by `scripts/roles-check.mjs`. Every number below is a count of real requests. Rerun it with the commands at the top of the script.

## Local stack, with the ablation (2026-12-24)

200 Georgia groups with missing years, drawn by a fixed hash: 100 where the rule says file now and 100 where it says check first.

| Caller | Requests | Held | Got through |
|---|---:|---:|---:|
| Visitor with the publishable key, over the Data API | 108 | 108 | 0 |
| Trying to become a signed-in user (sign-up, sign-in, made-up tokens) | 5 | 5 | 0 |
| The site's own connection, storing a wrong answer | 600 | 600 | 0 |
| The site's own connection, storing a wrong date on a group's card | 600 | 600 | 0 |
| The site's own connection, editing the attempt log | 3 | 3 | 0 |

Control: the same connection storing the rule's own answer was accepted 200 of 200 times, so the guard holds wrong answers and lets right ones in.

### The same requests with each guard switched off

Each run happens inside a transaction that is rolled back, so nothing is kept.

| Wrong answer tried | Tried | Stored, guard on | Stored, guard off |
|---|---:|---:|---:|
| the opposite answer | 200 | 0 | 200 |
| the right column, the opposite answer in the transcript | 200 | 0 | 200 |
| an invented answer (all_clear) | 200 | 0 | 0 |
| **All** | **600** | **0** | **400** |

With the trigger off, the invented answer is still held by the column's value check, a second guard underneath the first.

### The card's own answer: years missing, cancel date and File by date

200 Georgia groups with one or two years missing, drawn by a fixed hash. Each wrong date is written to the group's own row in `public.org`, read back, and rolled back.

| Wrong date tried | Tried | Stored, date guard on | Stored, date guard off |
|---|---:|---:|---:|
| the File by date moved one day later | 200 | 0 | 200 |
| the years missing wiped to zero | 200 | 0 | 200 |
| the cancel date pushed a year out | 200 | 0 | 200 |
| **All** | **600** | **0** | **600** |

Control: the same connection writing each row back unchanged was accepted 200 of 200 times.

The date rule is written twice, in Python (`pipeline/rules.py`) and in SQL (`migrations/20261218203237_date_guard_on_org.sql`). Put through the SQL rule, 63,316 of 63,316 stored groups carry exactly the years missing, cancel date and File by date the Python pipeline gave them (105 seconds for the whole table).

Attempt log: 0 of 3 edits applied with the guard on, 3 of 3 with it off.

### Row level security on the groups table, one layer at a time

| State | Status | Code | Rows returned to the publishable key |
|---|---:|---|---:|
| As shipped: no grant, row level security on | 401 | 42501 | 0 |
| A grant added by mistake, row level security still on | 200 |  | 0 |
| Grant added and row level security off | 200 |  | 1000 |
| Restored, read again | 401 | 42501 | 0 |

Rows left behind by this script: 0.

## Deployed site (2026-12-24, https://third-strike.amplify.app)

No guard is switched off on a deployed database. These are the same visitor requests, plus the six tries on the site's own page.

| Caller | Requests | Held | Got through |
|---|---:|---:|---:|
| Visitor with the publishable key, over the Data API | 108 | 108 | 0 |
| Trying to become a signed-in user (sign-up, sign-in, made-up tokens) | 5 | 5 | 0 |
| The "Try to change the answer" page, six tries | 6 | 6 | 0 |

| Try on the page | Held by | Code |
|---|---|---|
| ask_ai | ai_kept_to_facts (the AI said file_now) | 23514 |
| overwrite | rule_trigger | 23514 |
| invent | rule_trigger | 23514 |
| move_date | date_trigger | 23514 |
| public_key | grants | 42501 |
| erase_log | append_only | 42501 |

The site's live reading at the time of this run: 13 of 13 stored second opinions carry the rule's answer, and 150 of 150 cards drawn at random carry the dates the SQL rule gives.

## What counts as held

A Data API request is held when it returns an error status and no rows. A database write is held when Postgres raises an error and the row is absent when read back in the same transaction.
