// What the site costs to run this month, from two read-only Amplify Gen 3 commands:
// `app get` gives the database's BCU-hours (the free plan includes 100 a month), and
// `db query` sums what each Amazon Bedrock call cost, from the ai_call table.
// Hosting is on the free Basic plan. Writes content/running-cost.json for /status and the article.
//
//   node scripts/cost.mjs [--app third-strike] [--env production]

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const APP = arg("app", "third-strike");
const ENV = arg("env", "production");

const aws = (args) => JSON.parse(execFileSync("aws", ["amplifygen3", ...args, "--output", "json"], { encoding: "utf8" }));

const app = aws(["app", "get", "--app", APP]);
const usage = (app.Backend ?? app.App?.Backend)?.DatabaseUsage;
if (!usage) throw new Error("The service did not report BCU-hours this time; run again in a few minutes.");

const sql =
  "select count(*)::int as calls, coalesce(sum(cost_usd), 0)::float8 as usd from public.ai_call where created_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC'";
const [ai] = aws(["db", "query", sql, "--env", ENV]);

const now = new Date();
const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
const daysGone = (now - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) / 86_400_000;
const bcu = usage.MonthlyBackendCapacityUnitHours;

const cost = {
  as_of: now.toISOString(),
  month: now.toISOString().slice(0, 7),
  hosting_plan: "Amplify Basic (free)",
  bcu_hours: Math.round(bcu * 100) / 100,
  bcu_free: 100,
  // At this month's pace, the whole month's use.
  bcu_month_pace: Math.round((bcu / Math.max(daysGone, 1)) * daysInMonth * 10) / 10,
  bedrock_calls: Number(ai.calls),
  bedrock_usd: Math.round(Number(ai.usd) * 10000) / 10000,
};
writeFileSync(new URL("../content/running-cost.json", import.meta.url), JSON.stringify(cost, null, 2) + "\n");
console.log(cost);
