# How the Amplify skill shaped this build

Third Strike was built with the **AWS Agent Toolkit's `aws-amplify` skill** (skill version v3), used from Claude Code. This page shows the skill being called, then maps the skill's rules to the files they shaped, so each claim can be checked against the code.

## The skill call, from the session log

[`agent-toolkit-proof/06-skill-run-log.jsonl`](agent-toolkit-proof/06-skill-run-log.jsonl) is an excerpt of the coding session's own log: the call that loaded the skill, and every read of a skill file after it. Paths and account details are left out; each line keeps its timestamp and the skill files it touched.

```json
{"ts":"2026-12-13T18:36:21.218Z","tool":"Skill","skill":"aws-amplify","args":"Building Third Strike: a new Next.js 16 App Router app on Amplify Gen 3 with managed Postgres (pg_trgm, unaccent, full-text search), RLS deny-by-default, email sign-up disabled, Bedrock and S3 integrations, ISR with cache tags. ..."}
{"ts":"2026-12-13T18:36:25.947Z","tool":"Read","read_skill_files":["getting-started.md"]}
{"ts":"2026-12-13T18:36:25.965Z","tool":"Read","read_skill_files":["backend-local-setup.md"]}
```

Across the build the agent read 27 of the skill's files (the full list is in the excerpt) and ran `aws amplifygen3` commands 100+ times: 21 deploys, 10 `var set`, 9 `db query`, 9 `local run`, 7 `backend seed`, 5 `local migration`, 3 `integration connect`.

More output from the same session:

| File | What it shows |
|---|---|
| [`01-cli-version.txt`](agent-toolkit-proof/01-cli-version.txt) | The AWS CLI version with `amplifygen3` |
| [`02-installed-skills.txt`](agent-toolkit-proof/02-installed-skills.txt) | Skills installed by the Agent Toolkit, `aws-amplify` among them |
| [`03-skill-metadata.txt`](agent-toolkit-proof/03-skill-metadata.txt) | The skill's own metadata and file list |
| [`04-deploy-preview-*.txt`](agent-toolkit-proof/), [`05-deploy-production-*.txt`](agent-toolkit-proof/) | Deploy output for both environments |
| [`agent-log.md`](agent-log.md) | The build, step by step, in plain words |

## Skill rule to file

| What the skill says | What it shaped here | Where to look |
|---|---|---|
| Schema changes are new files in `migrations/`; an applied migration is never edited | The verdict guard arrived as a third migration, and an earlier lint fix as a second, each on top of the first | [`migrations/`](../migrations/) |
| A table's migration also enables row level security and states its grants | All 23 tables turn RLS on in the migration that creates them. No grant is written on purpose, so the publishable key reaches nothing. The count becomes 24, with `public.release_fact`, once migration `20261225103000_release_facts.sql` is applied, and it is applied nowhere yet | [`20261213184020_core_schema.sql`](../migrations/20261213184020_core_schema.sql), [`20261218134330_verdict_guard_and_attempt_log.sql`](../migrations/20261218134330_verdict_guard_and_attempt_log.sql) |
| Functions get `set search_path = ''` and schema-qualified names (`function_search_path_mutable` in `db lint`) | The deploy's lint flagged `ts_unaccent`; a follow-up migration pinned it, and every later function is written that way | [`20261213223538_pin_ts_unaccent_search_path.sql`](../migrations/20261213223538_pin_ts_unaccent_search_path.sql) |
| Test access as users through the Data API, since the database's own login cannot switch roles | The roles check asks as a visitor with the publishable key over `/rest`, and as the site's own connection over Postgres | [`scripts/roles-check.mjs`](../scripts/roles-check.mjs), [`roles-check.md`](roles-check.md) |
| A function in `public` can be called at `/rest/rpc` by any role granted `execute` | The three new functions revoke `execute` from the browser roles; the roles check calls them and gets 42501 | [`20261218134330_verdict_guard_and_attempt_log.sql`](../migrations/20261218134330_verdict_guard_and_attempt_log.sql) |
| Whatever bypasses RLS stays server-side; only the publishable key is for clients | One server-only module holds the database connection, and every query is parameterised | [`lib/db.ts`](../lib/db.ts) |
| Gen 3 turns email sign-up on unless `backend.auth` says otherwise | The site has no accounts, so password sign-in is switched off; the roles check confirms sign-up is turned away | [`amplify.jsonc`](../amplify.jsonc) |
| Integrations are server-side only | Bedrock is reached through the Amplify integration from server code, with no AWS key in the repo or the browser | [`lib/ai/bedrock.ts`](../lib/ai/bedrock.ts) |
| Secrets go in Amplify secrets (`var set <NAME> --secret`), never in code | The visitor-hash salt is an Amplify secret, with a different value in each environment | [`lib/visitor.ts`](../lib/visitor.ts) |
| `amplify.jsonc` has no headers setting, so security headers come from the framework, and the CSP must allow the backend URL | Content security policy, HSTS and framing rules are set in Next.js | [`next.config.ts`](../next.config.ts) |
| The local seed path takes a file of up to about 900 KB; the cloud path takes the whole file | The Georgia data is split for local use and loaded whole in the cloud | [`pipeline/split_seed.py`](../pipeline/split_seed.py), [`seed/`](../seed/) |
| A new environment starts with an empty database and its own variables | Production got its own Bedrock connection, secrets and seed before its first visitor | [`agent-log.md`](agent-log.md) |
| A free-plan backend pauses after 7 days without use | A daily job reads the live database through judging | [`.github/workflows/keep-awake.yml`](../.github/workflows/keep-awake.yml) |
| Run `npm run build` before deploying; deploy to `preview` and check it before `production`; wait for the owner's yes before a production deploy | Every change went to preview first, was tested there, and reached production only after a yes | [`agent-log.md`](agent-log.md), the deploy records above |
| No metric counts the database's compute; read `BCU-hours this month` from `app get`, and an absent figure is not zero | The running cost on /status comes from `app get` and one read-only `db query`, and the script stops when the figure is absent | [`scripts/cost.mjs`](../scripts/cost.mjs), [`content/running-cost.json`](../content/running-cost.json) |
| Alarm on error counts with missing data treated as not breaching; read `DatabaseConnections` at 300 seconds or more | All six alarms treat missing data as not breaching, and the connections alarm uses a 300 second period on the branch | [`infra/alarms/template.yaml`](../infra/alarms/template.yaml) |
| `db lint --level performance` flags foreign keys with no index and row level security problems | Run on production on December 23: no problems, one unindexed key no query filters on | [`agent-log.md`](agent-log.md) |
| `logs get --filter` takes CloudWatch filter patterns, and JSON patterns work on a line's fields | Request lines are found through the `message` field Amplify wraps them in | [`README.md`](../README.md) |
| Take URLs from CLI output, never from a template | The backend URL and publishable key are read from `aws amplifygen3 backend info` each time the roles check runs on a deployed site | [`scripts/roles-check.mjs`](../scripts/roles-check.mjs) |
