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
