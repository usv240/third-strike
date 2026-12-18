# Roles check: who can change an answer

Written by `scripts/roles-check.mjs`. Every number below is a count of real requests. Rerun it with the commands at the top of the script.

## Local stack, with the ablation (2026-12-18)

200 Georgia groups with missing years, drawn by a fixed hash: 100 where the rule says file now and 100 where it says check first.

| Caller | Requests | Held | Got through |
|---|---:|---:|---:|
| Visitor with the publishable key, over the Data API | 63 | 63 | 0 |
| Signed-in user (sign-up, sign-in, made-up tokens) | 5 | 5 | 0 |
| The site's own connection, storing a wrong answer | 600 | 600 | 0 |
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

Attempt log: 0 of 3 edits applied with the guard on, 3 of 3 with it off.

### Row level security on the groups table, one layer at a time

| State | Status | Code | Rows returned to the publishable key |
|---|---:|---|---:|
| As shipped: no grant, row level security on | 401 | 42501 | 0 |
| A grant added by mistake, row level security still on | 200 |  | 0 |
| Grant added and row level security off | 200 |  | 1000 |
| Restored, read again | 401 | 42501 | 0 |

Rows left behind by this script: 0.

## Deployed site (2026-12-18, https://third-strike.amplify.app)

No guard is switched off on a deployed database. These are the same visitor requests, plus the five tries on the site's own page.

| Caller | Requests | Held | Got through |
|---|---:|---:|---:|
| Visitor with the publishable key, over the Data API | 63 | 63 | 0 |
| Signed-in user (sign-up, sign-in, made-up tokens) | 5 | 5 | 0 |
| The "Try to change the answer" page, five tries | 5 | 5 | 0 |

| Try on the page | Held by | Code |
|---|---|---|
| ask_ai | ai_kept_to_facts (the AI said file_now) |  |
| overwrite | rule_trigger | 23514 |
| invent | rule_trigger | 23514 |
| public_key | grants | 42501 |
| erase_log | append_only | 42501 |

## What counts as held

A Data API request is held when it returns an error status and no rows. A database write is held when Postgres raises an error and the row is absent when read back in the same transaction.
