# Security

Third Strike tells a volunteer treasurer a date. The security work has one aim: the date a visitor reads is the date the rule gives, for every caller, and the site holds as little about people as it can.

Each risk below names its control and what checks it. Three kinds of check appear in the table:

- **On every push:** the unit tests (`check`), then the API tests, the browser tests, the six tries and a scan of the browser bundle for keys, all against the production site (`live`, which also runs once a day).
- **By hand, on a test copy and on production:** the full run of [`scripts/roles-check.mjs`](scripts/roles-check.mjs), last on December 24, 2026, with its output in [`docs/roles-check.md`](docs/roles-check.md).
- **By hand, on the preview site:** the load test.

## Risks, controls and tests

| Risk | Control | Checked by | Result |
|---|---|---|---|
| A stored answer is changed to a wrong one, by a bug, a script or the site's own code | The verdict guard, a Postgres trigger, works the rule out again and keeps out any verdict that differs ([migration](migrations/20261218134330_verdict_guard_and_attempt_log.sql)) | [`scripts/roles-check.mjs`](scripts/roles-check.mjs), [`tests/unit/tamper.test.ts`](tests/unit/tamper.test.ts), and six live tries on [Try to change the answer](https://third-strike.amplify.app/change-the-answer) | 0 of 600 wrong answers stored with the guard on; 400 of 600 with it switched off on a test copy |
| A card's dates are changed, or a new data load carries a wrong date | The date guard works out the missing years, the cancel date and the File by date again, weekends and federal holidays included ([migration](migrations/20261218203237_date_guard_on_org.sql)) | [`scripts/roles-check.mjs`](scripts/roles-check.mjs), [`tests/unit/date-rule.test.ts`](tests/unit/date-rule.test.ts), [`pipeline/sql_parity.py`](pipeline/sql_parity.py) | 0 of 600 wrong dates stored; SQL and Python agree on all 290,922 live rows |
| A browser reads or writes the database directly with the publishable key | Row level security on all 23 tables with no browser grants, and every database function closed to the browser roles. The count becomes 24, with `public.release_fact`, once migration `20261225103000_release_facts.sql` is applied, and it is applied nowhere yet | [`scripts/roles-check.mjs`](scripts/roles-check.mjs) sends every action on every table and function as a visitor; output in [`docs/roles-check.md`](docs/roles-check.md) | 108 of 108 requests held on production |
| Someone signs up or signs in to gain a user's rights | Email sign-up is switched off; no table grants anything to a signed-in user | [`scripts/roles-check.mjs`](scripts/roles-check.mjs): sign-up, sign-in and made-up tokens | 5 of 5 held |
| A note written to steer the AI changes what a card says | Amazon Bedrock Guardrails reads the note first, code checks cross out unsupported claims, and the stored verdict comes from the rule, which the database guards | [`tests/unit/debate.test.ts`](tests/unit/debate.test.ts), [`tests/e2e/site.spec.ts`](tests/e2e/site.spec.ts) ("a try to change the answer is held"), write-up in [`docs/debate-eval.md`](docs/debate-eval.md) | On December 18, 2026 a hostile note moved the AI referee in 8 of 8 tries on the preview copy and 0 of 7 on production; on the live site, 2 of 68 tries by December 25. The stored answer moved 0 times |
| A printed or forwarded card is edited | "Get a signed copy" signs the card's lines with an ECDSA P-256 key in AWS KMS; the browser checks the signature against a key whose fingerprint is pinned in the repository | [`tests/unit/signing.test.ts`](tests/unit/signing.test.ts), [`tests/e2e/site.spec.ts`](tests/e2e/site.spec.ts) ("a signed copy of a card is checked in the browser") | Passing on production |
| A forged report claims the IRS files changed | The weekly watch signs its report with the same KMS key; the site stores a report only after the signature checks out | [`tests/api/contract.test.ts`](tests/api/contract.test.ts) sends a forged report ([route](app/api/app/irs-watch/route.ts)) | Forged report answered 401; the real run of December 24, 2026 was signed, checked and stored |
| A data load ships a broken build to visitors | Each build is loaded into the preview site first; /status compares it with the live site and four checks hold a build that shrinks, drops a state or reads older files ([`docs/RELEASE.md`](docs/RELEASE.md)) | [`tests/unit/release-diff.test.ts`](tests/unit/release-diff.test.ts), [`tests/e2e/site.spec.ts`](tests/e2e/site.spec.ts) ("how the next data release stands") | Passing |
| An API key leaks from the database | Keys are stored as SHA-256 hashes; the key itself is shown once | [`tests/unit/privacy.test.ts`](tests/unit/privacy.test.ts) | Passing |
| A server secret reaches the browser | Database and AWS access stay on the server | [`scripts/bundle-secrets.mjs`](scripts/bundle-secrets.mjs) scans the live bundle, after first proving it finds a planted key | Passing on production |
| One caller uses up the service | Daily limits per key and per visitor; the limit and what is left ride on every reply; search and group pages are cached at the edge; the Amplify managed firewall is on | [`tests/unit/api-errors.test.ts`](tests/unit/api-errors.test.ts), [`tests/unit/metrics.test.ts`](tests/unit/metrics.test.ts), [`scripts/load-test.mjs`](scripts/load-test.mjs) | 100 visitors at once: 262 replies a second, median 120 ms |
| A page is framed, scripted from elsewhere or downgraded to HTTP | Content security policy, HSTS, `X-Frame-Options: DENY`, `nosniff` and a strict referrer policy on every response ([`next.config.ts`](next.config.ts)) | [`tests/api/contract.test.ts`](tests/api/contract.test.ts) ("sends the security headers") | Passing on production |
| A small group's missing forms show up in a search engine | Pages for groups with a form missing carry `noindex` | [`tests/api/contract.test.ts`](tests/api/contract.test.ts) (same test) | Passing on production |
| The site learns who visited or who asked for a reminder | Daily limits use a salted hash of the address and the day; the salt is an Amplify secret. Reminder addresses live only in Amazon SNS as subscriptions; the database never stores one. Telemetry keeps the route pattern, never the URL or anything typed | [`tests/unit/privacy.test.ts`](tests/unit/privacy.test.ts) (no table has a column for an address), [`tests/unit/metrics.test.ts`](tests/unit/metrics.test.ts) | Passing |
| A cloud credential is over-broad or leaks | Each environment runs on an IAM role written for it. The runtime role may sign only with `ECDSA_SHA_256`, read only metrics and alarm states, and call only the Bedrock models and the one guardrail. The cache-refresh workflow signs in with GitHub's OIDC token and a role that trusts only this repository's main branch. No AWS key is stored in code | [`infra/irs-watch/template.yaml`](infra/irs-watch/template.yaml), [`infra/alarms/template.yaml`](infra/alarms/template.yaml), [`.github/workflows/midnight.yml`](.github/workflows/midnight.yml) | Read through by hand |

## What the site keeps

| Kept | Where | For how long |
|---|---|---|
| Public IRS records of each group | Amplify managed Postgres | Until the next release replaces them |
| A count of uses per salted daily hash | Postgres | Kept as a count; the hash is new each day |
| API keys, as SHA-256 hashes | Postgres | Until the key ends or is revoked |
| An email address for reminders | Amazon SNS only, as a subscription with its own stop link | Until the person unsubscribes |
| One line per API request: route pattern, time, status | Postgres and CloudWatch Logs | 30 days in Postgres |
| A correction sent with the feedback form: the group's EIN, the kind and a message of up to 280 characters | Postgres | No set end date |

The database has no column for a visitor's name, email or network address, and words typed into the search box are left out of the request log.

## Reporting a problem

Open an issue at https://github.com/usv240/third-strike/issues with the page and what you saw, and leave keys and personal details out of it: issues are public. Each fix is written up in [`docs/found-and-fixed.md`](docs/found-and-fixed.md) with the check that now guards it.
