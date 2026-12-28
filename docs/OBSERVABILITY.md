# Speed, errors, load and cost

How Third Strike measures itself, what the figures were on the last reading, and where it falls short of its own targets. The live figures are on the [Status page](https://third-strike.amplify.app/status), which reads them as it loads.

## The last reading: December 27, 2026

Read from the public Status page. These move, so check the page for today's.

| Measure | Target | Reading | Met? |
|---|---|---|---|
| API requests answered without a server error, 30 days | 99.5% | 99.58% (25 server errors in 5,934 requests) | Yes, with 16% of the error budget left |
| API requests answered in under one second | 95% | 94.19% | No. On December 27 alone it was 97.3% |
| CloudWatch alarms | All quiet | All 6 quiet or waiting for data | Yes |
| Database compute this month, both copies | 100 BCU-hours free | 21.75 used by December 24, a pace of about 28.7 for the month | Yes |

**Where the misses come from.** The 25 errors are counted and explained, and all stay in the count.

- 23 fell inside one half hour on December 23, 2026. An AI reviewer we set up as a strict contest judge sent searches of punctuation only, oversized district lists and a malformed Origin header. Each of those inputs now gets a plain answer and has a test.
- 2 came on December 24: a district lookup that ran past its time limit beside our browser tests, which led to the stored search name, and the first reading of the release summary, which now runs one query at a time.
- By route over the 7 days to December 25: the district lookup had 17 errors, search 6, and the starter key route 1.
- On speed, 351 requests took a second or more in the 7 days to December 27. The list matcher had 163 of them, the tries page 62 (its live AI tries wait on Bedrock), the district lookup 46 and search 32.
- In the 7 days to December 25, four of the busiest routes had a 95th percentile over one second: the list matcher (2.1 s), the district lookup (2.6 s), the tries page (1.5 s) and search (1.1 s). For the matcher, the district lookup and search, 96% to 100% of the time was spent waiting on Postgres.

The window is 30 days, so the errors of December 23 stay in the figure until late January. We show the miss as it is.

## How each thing is measured

| What | How |
|---|---|
| Every API request timed | All 29 API routes run inside `observed()` ([`lib/telemetry.ts`](../lib/telemetry.ts)). It times the request on the server and, through `AsyncLocalStorage`, the part spent waiting on Postgres. After the reply has gone it writes one row to `public.request_metric` and one JSON line to the runtime log in CloudWatch Logs. Only the route pattern is kept, never the URL or anything typed. |
| Targets and an error budget | [/status](https://third-strike.amplify.app/status) reads those rows live: 99.5% of requests without a server error and 95% under one second over 30 days (the small speed reports browsers send are left out), the share of the error budget left, and per route the median, 95th and 99th percentile, errors and the share of time spent in the database. |
| Real visitors' Core Web Vitals | Browsers send LCP, INP, CLS, FCP and TTFB with `useReportWebVitals` and `sendBeacon`, with the kind of page and phone or desktop, never the URL. /status shows the 75th percentile, as Google measures them. Our own browser tests were counted there until December 24, 2026 and are left out since, so the figures become visitors only over the following 30 days. |
| Amplify's own figures | /status also reads AWS/AmplifyGen3 metrics for the last 24 hours from CloudWatch ([`lib/aws-metrics.ts`](../lib/aws-metrics.ts)): requests per hour as a bar chart, server errors, the edge cache hit rate, firewall blocks, the slowest hour's 99th percentile and the most database connections, of the 150 the database takes. The page caches them for 10 minutes. Only the production role may read them (`cloudwatch:GetMetricData`, `cloudwatch:DescribeAlarms`); preview shows the rest of the page without them. |
| Alarms | Six CloudWatch alarms from [`infra/alarms/template.yaml`](../infra/alarms/template.yaml) watch server errors, slow replies, database connections, firewall blocks, the edge cache and the weekly IRS watch Lambda. /status shows each one's state as it is now. |

## Load test

[`scripts/load-test.mjs`](../scripts/load-test.mjs) runs more and more visitors at once against the site. Both runs below were on the preview copy (same code, same free plan), from one laptop, on December 23, 2026. Both are on /status.

- **The groups people look up again and again.** 11,290 requests in 4 steps of 20 seconds, with no errors. At 100 visitors at once: 262 replies a second, median 120 ms, 95th percentile 1.7 s, with the Amplify edge cache serving group pages and searches.
- **Every request a different group, so nothing is cached.** This finds the free plan's limit. At 50 visitors at once it served 53 replies a second, mixed pages and searches. The searches past what one database compute unit can take answered "resting, try again" within a few seconds, while cached pages kept working.

**What the load test changed.**

- Group pages were rendered on every visit, because the page read `?tour=1` on the server. The tour now reads it in the browser, and each group page is cached for an hour.
- Search answers are cached at the edge for 10 minutes.
- Search tries the word index first (about 3 ms) and runs the close-spelling search (about 500 ms) only when the words leave room on the page. On 10 sample searches the answers are identical.
- Each server instance keeps 2 database connections instead of 4. The database takes 150 in all and Amplify started 39 instances at 100 visitors. A query that meets "too many connections" waits and tries again.

**What was not tested.** These runs were against the preview copy, not production. They ran from one machine, 20 seconds a step.

## What it costs to run

[`scripts/cost.mjs`](../scripts/cost.mjs) asks Amplify itself, with two read-only commands: `aws amplifygen3 app get` for the database's BCU-hours this month and `aws amplifygen3 db query` for the sum of what each Amazon Bedrock call logged. To run it: `node scripts/cost.mjs`.

| Item | Reading on December 24, 2026 |
|---|---|
| Hosting, server code, logs and the managed firewall | $0 on the free Amplify Basic plan |
| Database compute | 21.75 of the free 100 BCU-hours, both copies. Pace for the month: about 28.7 |
| Amazon Bedrock on production this month | $0.0384 for 97 calls, priced from the tokens each call reported |
| AWS KMS signing key | $1.00 a month from December 22, 2026, plus $0.15 for every 10,000 signatures |
| SNS reminder emails, the weekly Lambda with its schedules, six CloudWatch alarms | Inside the AWS free tier at today's use |

**The whole build, December 13 to 23, 2026: $1.73.** Amplify $0.00. Bedrock test runs $1.62 (five full 200-case runs). Bedrock live calls $0.05 (120 calls on production and preview). KMS $0.06. GitHub Actions $0.00. The [How it is built](https://third-strike.amplify.app/stack) page shows the same table.

**A normal month.** $0.00 for Amplify on the free plan. About $1 for Bedrock at 30 new second opinions a day, since each answer is stored and a repeat visit costs nothing. $1.00 for the KMS key. With the daily limits, the most the site can spend on AI is under a dollar a day.

## Finding a failed request in the log

Each request's JSON line sits inside Amplify's own log line, under `message`. This lists the failed ones:

```bash
aws amplifygen3 logs get -e production --since 24h --filter '{ $.message = "*\"metric\":\"request\"*\"error\":true*" }'
```

Run on December 24 it listed 23, all inside one half hour on December 23. Two more came later on December 24. /status counts all 25.

To follow one request three ways (the reply, its log line by request id, and the row Postgres stored): `node scripts/log-reconcile.mjs --site https://third-strike.amplify.app --env production`. It needs read access to the log group. CI uses its OIDC role.
