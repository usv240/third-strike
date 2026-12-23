// Georgia's school parent groups and booster clubs, by where they stand.
// Same name test as pipeline/analysis/reach_title1.py: PTA, PTO, PTSA, PARENT TEACHER or BOOSTER as a whole word.
//
//   node scripts/school-count.mjs        (local stack running: aws amplifygen3 local run)
//
// Prints the figures content/stats.ts carries under `schoolGroups`.
import { readFileSync } from "node:fs";
import pg from "pg";

const cfg = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const url = new URL(cfg.db_url);
const client = new pg.Client({ host: url.hostname, port: Number(url.port), user: url.username, database: url.pathname.slice(1), password: readFileSync(".secrets/db_password", "utf8").trim() });
await client.connect();
const SCHOOL = String.raw`\m(PTA|PTO|PTSA|PARENT TEACHERS?|BOOSTERS?)\M`;
const { rows } = await client.query(
  `with o as (
     select status, (name ~* $1 or display_name ~* $1) as school
       from public.org where state = 'GA' and status <> 'not_required' and ein <> 1234567)
   select school,
          count(*)::int as must_file,
          count(*) filter (where status = 'one')::int as one_missing,
          count(*) filter (where status in ('two', 'two_recent'))::int as two_missing,
          count(*) filter (where status in ('three_pending', 'revoked', 'revoked_window'))::int as cancelled,
          count(*) filter (where status = 'unclear')::int as unclear
     from o group by school order by school`,
  [SCHOOL],
);
const rel = (await client.query(`select as_of::text from public.data_release order by id desc limit 1`)).rows[0];
await client.end();
const all = { must_file: 0, one_missing: 0, two_missing: 0, cancelled: 0, unclear: 0 };
for (const r of rows) for (const k of Object.keys(all)) all[k] += r[k];
const school = rows.find((r) => r.school);
const behind = (x) => x.one_missing + x.two_missing + x.cancelled + x.unclear;
console.log(JSON.stringify({
  as_of: rel.as_of,
  school: { mustFile: school.must_file, one: school.one_missing, two: school.two_missing, cancelled: school.cancelled, unclear: school.unclear, behind: behind(school) },
  all: { mustFile: all.must_file, one: all.one_missing, two: all.two_missing, cancelled: all.cancelled, unclear: all.unclear, behind: behind(all) },
}, null, 2));
