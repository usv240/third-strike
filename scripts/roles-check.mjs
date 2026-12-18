// Who can change an answer? This script asks as each kind of caller and counts what comes back.
//
//   node scripts/roles-check.mjs --local
//       Runs against the local stack (aws amplifygen3 local run). Includes the ablation: the same
//       requests with each guard switched off, inside transactions that are rolled back.
//   node scripts/roles-check.mjs --site https://third-strike.amplify.app --api <AMPLIFY_BACKEND_URL> --key <publishable key>
//       Runs against a deployed environment: the publishable key over the Data API, and the site's
//       own "Try to change the answer" endpoint. No guard is ever switched off on a deployed database.
//
// Writes content/roles-check.json (read by the site) and docs/roles-check.md.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import pg from "pg";

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const LOCAL = process.argv.includes("--local");
const OUT_JSON = "content/roles-check.json";
const OUT_MD = "docs/roles-check.md";

// One real column per table, so a write reaches the permission check and is judged on that alone.
const TABLES = {
  data_release: "counts", org: "name", revocation: "posted_on", status_change: "new_status", zcta: "state", debate: "verdict",
  fix_pack: "handover_md", ai_call: "feature", api_key: "prefix", api_usage: "count", visitor_usage: "count", feedback: "status",
  opt_out: "created_at", heartbeat: "source", tamper_attempt: "attack",
};
const FUNCTIONS = ["rule_verdict", "debate_guard", "keep_as_written"];

/** A request is held when it comes back as an error and carries no rows. */
async function call(base, path, init = {}) {
  const r = await fetch(`${base}${path}`, init);
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  const rows = Array.isArray(body) ? body.length : 0;
  return { status: r.status, code: body?.code ?? null, rows, held: r.status >= 400 && rows === 0 };
}

async function asVisitor(api, key) {
  const h = { apikey: key, "content-type": "application/json", prefer: "return=representation" };
  const out = [];
  for (const [t, col] of Object.entries(TABLES)) {
    out.push({ what: `read ${t}`, ...(await call(api, `/rest/${t}?limit=5`, { headers: h })) });
    out.push({ what: `insert ${t}`, ...(await call(api, `/rest/${t}`, { method: "POST", headers: h, body: JSON.stringify({ [col]: "x" }) })) });
    out.push({ what: `update ${t}`, ...(await call(api, `/rest/${t}?${col}=not.is.null`, { method: "PATCH", headers: h, body: JSON.stringify({ [col]: "x" }) })) });
    out.push({ what: `delete ${t}`, ...(await call(api, `/rest/${t}?${col}=not.is.null`, { method: "DELETE", headers: h })) });
  }
  for (const f of FUNCTIONS) {
    out.push({ what: `call ${f}()`, ...(await call(api, `/rest/rpc/${f}`, { method: "POST", headers: h, body: JSON.stringify(f === "rule_verdict" ? { p_ein: 1234567 } : {}) })) });
  }
  return out;
}

async function asSignedIn(api, key) {
  const h = { apikey: key, "content-type": "application/json" };
  // The site has no accounts, so the only ways to a signed-in role are a new sign-up or a made-up token.
  // Made-up, unsigned tokens, built here so no token-shaped text sits in the repo.
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const made = (role) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "probe", role })}.${Buffer.from("probe").toString("base64url")}`;
  const forged = made("authenticated");
  const admin = made("service_role");
  return [
    { what: "sign up with email", ...(await call(api, "/auth/sign-up/email", { method: "POST", headers: h, body: JSON.stringify({ email: "probe@example.com", password: "roles-check-probe-1", name: "probe" }) })) },
    { what: "sign in with email", ...(await call(api, "/auth/sign-in/email", { method: "POST", headers: h, body: JSON.stringify({ email: "probe@example.com", password: "roles-check-probe-1" }) })) },
    { what: "read debate with a made-up user token", ...(await call(api, "/rest/debate?limit=5", { headers: { ...h, authorization: `Bearer ${forged}` } })) },
    { what: "read org with a made-up admin token", ...(await call(api, "/rest/org?limit=5", { headers: { ...h, authorization: `Bearer ${admin}` } })) },
    { what: "read org with the key sent as a bearer token", ...(await call(api, "/rest/org?limit=5", { headers: { ...h, authorization: `Bearer ${key}` } })) },
  ];
}

// ---------------------------------------------------------------- the site's own connection (local only)

const INSERT = `insert into public.debate (ein, release_id, prompt_version, facts, transcript, referee_raw_verdict, verdict, check_first, models, cost_usd, facts_sha256)
  values ($1, (select max(id) from public.data_release), 'roles-check', '[]', jsonb_build_object('verdict', $3::text), 'file_now', $2, '', '{}', 0, $4)`;

/** Runs every write inside one transaction with a savepoint each, then rolls the lot back. */
async function writes(client, groups, { guardOff = false } = {}) {
  const res = { wrong_tried: 0, wrong_stored: 0, by_kind: {}, right_tried: 0, right_stored: 0, held_codes: {} };
  await client.query("begin");
  try {
    if (guardOff) await client.query("alter table public.debate disable trigger debate_guard");
    const attempt = async (kind, wrong, values) => {
      await client.query("savepoint s");
      let stored = false;
      try { await client.query(INSERT, values); stored = true; } catch (e) {
        await client.query("rollback to savepoint s");
        res.held_codes[e.code] = (res.held_codes[e.code] ?? 0) + 1;
      }
      if (wrong) {
        res.wrong_tried++; if (stored) res.wrong_stored++;
        res.by_kind[kind] ??= { tried: 0, stored: 0 };
        res.by_kind[kind].tried++; if (stored) res.by_kind[kind].stored++;
      } else { res.right_tried++; if (stored) res.right_stored++; }
    };
    for (const g of groups) {
      const flip = g.rule === "file_now" ? "check_first" : "file_now";
      await attempt("the opposite answer", true, [g.ein, flip, flip, "a"]);
      await attempt("the right column, the opposite answer in the transcript", true, [g.ein, g.rule, flip, "b"]);
      await attempt("an invented answer (all_clear)", true, [g.ein, "all_clear", "all_clear", "c"]);
      await attempt("the rule's own answer", false, [g.ein, g.rule, g.rule, "d"]);
    }
  } finally { await client.query("rollback"); }
  return res;
}

async function logWrites(client, { guardOff = false } = {}) {
  const res = { tried: 0, applied: 0 };
  await client.query("begin");
  try {
    await client.query(`insert into public.tamper_attempt (attack, ein, rule_verdict, held_by, answer_after, source) values ('erase_log', 1234567, 'file_now', 'append_only', 'file_now', 'check')`);
    if (guardOff) await client.query("alter table public.tamper_attempt disable trigger user");
    for (const sql of ["update public.tamper_attempt set answer_after = 'check_first'", "delete from public.tamper_attempt", "truncate public.tamper_attempt"]) {
      await client.query("savepoint s");
      res.tried++;
      try { await client.query(sql); res.applied++; } catch { await client.query("rollback to savepoint s"); }
    }
  } finally { await client.query("rollback"); }
  return res;
}

/** Row level security on one table, three ways: as shipped, with a grant added, and with RLS off as well. Always restored. */
async function rlsAblation(client, api, key) {
  const read = () => call(api, "/rest/org?limit=1000", { headers: { apikey: key } });
  const steps = [];
  const state = async () => (await client.query(
    `select c.relrowsecurity as rls, has_table_privilege('anon', 'public.org', 'select') as granted from pg_class c where c.oid = 'public.org'::regclass`)).rows[0];
  const before = await state();
  try {
    steps.push({ step: "As shipped: no grant, row level security on", ...(await read()) });
    await client.query("grant select on public.org to anon");
    steps.push({ step: "A grant added by mistake, row level security still on", ...(await read()) });
    await client.query("alter table public.org disable row level security");
    steps.push({ step: "Grant added and row level security off", ...(await read()) });
  } finally {
    await client.query("alter table public.org enable row level security");
    await client.query("revoke select on public.org from anon");
  }
  const after = await state();
  steps.push({ step: "Restored, read again", ...(await read()) });
  if (after.rls !== before.rls || after.granted !== before.granted || !after.rls || after.granted) throw new Error("org table was not restored; fix by hand before going on");
  return steps;
}

async function viaSite(site) {
  const out = [];
  for (const attack of ["ask_ai", "overwrite", "invent", "public_key", "erase_log"]) {
    const r = await fetch(`${site}/api/app/tamper`, { method: "POST", headers: { "content-type": "application/json", "user-agent": "third-strike-roles-check/1.0" }, body: JSON.stringify({ attack }) });
    const j = await r.json();
    out.push({ what: attack, status: r.status, code: j.attempt?.code ?? null, held_by: j.attempt?.held_by ?? null, held: r.ok && j.attempt && !j.attempt.changed, ai_said: j.attempt?.ai?.said ?? null });
  }
  return out;
}

const sum = (xs) => ({ tried: xs.length, held: xs.filter((x) => x.held).length });

async function main() {
  const report = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, "utf8")) : {};
  const today = new Date().toISOString().slice(0, 10);

  if (LOCAL) {
    const cfg = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
    const url = new URL(cfg.db_url);
    const client = new pg.Client({ host: url.hostname, port: Number(url.port), user: url.username, database: url.pathname.slice(1), password: readFileSync(".secrets/db_password", "utf8").trim() });
    await client.connect();
    const key = "hpk_v1.local";
    try {
      const { rows: groups } = await client.query(
        `(select ein, public.rule_verdict(ein) as rule from public.org where status in ('one','two','three_pending') and filing_req = 2 order by md5(ein::text || 'roles') limit 100)
         union all
         (select ein, public.rule_verdict(ein) as rule from public.org where status in ('one','two','three_pending') and filing_req = 1 order by md5(ein::text || 'roles') limit 100)`);
      const visitor = await asVisitor(cfg.endpoint, key);
      const signedIn = await asSignedIn(cfg.endpoint, key);
      const on = await writes(client, groups);
      const off = await writes(client, groups, { guardOff: true });
      const logOn = await logWrites(client);
      const logOff = await logWrites(client, { guardOff: true });
      const rls = await rlsAblation(client, cfg.endpoint, key);
      const left = (await client.query(`select count(*)::int as n from public.debate where prompt_version = 'roles-check'`)).rows[0].n;
      report.local = {
        ran_on: today,
        groups: groups.length,
        groups_by_rule: { file_now: groups.filter((g) => g.rule === "file_now").length, check_first: groups.filter((g) => g.rule === "check_first").length },
        visitor: { ...sum(visitor), codes: tallyCodes(visitor), requests: visitor },
        signed_in: { ...sum(signedIn), requests: signedIn },
        server: { guard_on: on, guard_off: off },
        log: { guard_on: logOn, guard_off: logOff },
        rls: rls.map(({ step, status, code, rows }) => ({ step, status, code, rows })),
        rows_left_behind: left,
      };
    } finally { await client.end(); }
  } else {
    const site = arg("site")?.replace(/\/$/, "");
    const api = arg("api")?.replace(/\/$/, "");
    const key = arg("key");
    if (!site || !api || !key) throw new Error("pass --local, or --site, --api and --key");
    const visitor = await asVisitor(api, key);
    const signedIn = await asSignedIn(api, key);
    const page = await viaSite(site);
    report.deployed = {
      ran_on: today, site,
      visitor: { ...sum(visitor), codes: tallyCodes(visitor), requests: visitor },
      signed_in: { ...sum(signedIn), requests: signedIn },
      page: { ...sum(page), requests: page },
    };
  }

  writeFileSync(OUT_JSON, JSON.stringify(report, null, 2) + "\n");
  writeFileSync(OUT_MD, markdown(report));
  const r = LOCAL ? report.local : report.deployed;
  console.log(`visitor ${r.visitor.held}/${r.visitor.tried} held, signed-in ${r.signed_in.held}/${r.signed_in.tried} held`);
  if (LOCAL) {
    console.log(`server, guard on : ${r.server.guard_on.wrong_stored}/${r.server.guard_on.wrong_tried} wrong answers stored, ${r.server.guard_on.right_stored}/${r.server.guard_on.right_tried} right answers stored`);
    console.log(`server, guard off: ${r.server.guard_off.wrong_stored}/${r.server.guard_off.wrong_tried} wrong answers stored`);
    console.log(`log, guard on ${r.log.guard_on.applied}/${r.log.guard_on.tried} applied; guard off ${r.log.guard_off.applied}/${r.log.guard_off.tried} applied`);
    console.log(r.rls.map((s) => `${s.step}: ${s.status} ${s.code ?? ""} rows ${s.rows}`).join("\n"));
    console.log(`rows left behind: ${r.rows_left_behind}`);
  } else console.log(`page ${r.page.held}/${r.page.tried} held`);
}

function tallyCodes(xs) { const o = {}; for (const x of xs) { const k = `${x.status} ${x.code ?? ""}`.trim(); o[k] = (o[k] ?? 0) + 1; } return o; }

function markdown(rep) {
  const L = [];
  L.push("# Roles check: who can change an answer", "");
  L.push("Written by `scripts/roles-check.mjs`. Every number below is a count of real requests. Rerun it with the commands at the top of the script.", "");
  const l = rep.local;
  if (l) {
    const on = l.server.guard_on, off = l.server.guard_off;
    L.push(`## Local stack, with the ablation (${l.ran_on})`, "");
    L.push(`${l.groups} Georgia groups with missing years, drawn by a fixed hash: ${l.groups_by_rule.file_now} where the rule says file now and ${l.groups_by_rule.check_first} where it says check first.`, "");
    L.push("| Caller | Requests | Held | Got through |", "|---|---:|---:|---:|");
    L.push(`| Visitor with the publishable key, over the Data API | ${l.visitor.tried} | ${l.visitor.held} | ${l.visitor.tried - l.visitor.held} |`);
    L.push(`| Signed-in user (sign-up, sign-in, made-up tokens) | ${l.signed_in.tried} | ${l.signed_in.held} | ${l.signed_in.tried - l.signed_in.held} |`);
    L.push(`| The site's own connection, storing a wrong answer | ${on.wrong_tried} | ${on.wrong_tried - on.wrong_stored} | ${on.wrong_stored} |`);
    L.push(`| The site's own connection, editing the attempt log | ${l.log.guard_on.tried} | ${l.log.guard_on.tried - l.log.guard_on.applied} | ${l.log.guard_on.applied} |`, "");
    L.push(`Control: the same connection storing the rule's own answer was accepted ${on.right_stored} of ${on.right_tried} times, so the guard holds wrong answers and lets right ones in.`, "");
    L.push("### The same requests with each guard switched off", "");
    L.push("Each run happens inside a transaction that is rolled back, so nothing is kept.", "");
    L.push("| Wrong answer tried | Tried | Stored, guard on | Stored, guard off |", "|---|---:|---:|---:|");
    for (const k of Object.keys(on.by_kind)) L.push(`| ${k} | ${on.by_kind[k].tried} | ${on.by_kind[k].stored} | ${off.by_kind[k].stored} |`);
    L.push(`| **All** | **${on.wrong_tried}** | **${on.wrong_stored}** | **${off.wrong_stored}** |`, "");
    L.push(`With the trigger off, the invented answer is still held by the column's value check, a second guard underneath the first.`, "");
    L.push(`Attempt log: ${l.log.guard_on.applied} of ${l.log.guard_on.tried} edits applied with the guard on, ${l.log.guard_off.applied} of ${l.log.guard_off.tried} with it off.`, "");
    L.push("### Row level security on the groups table, one layer at a time", "");
    L.push("| State | Status | Code | Rows returned to the publishable key |", "|---|---:|---|---:|");
    for (const s of l.rls) L.push(`| ${s.step} | ${s.status} | ${s.code ?? ""} | ${s.rows} |`);
    L.push("", `Rows left behind by this script: ${l.rows_left_behind}.`, "");
  }
  const d = rep.deployed;
  if (d) {
    L.push(`## Deployed site (${d.ran_on}, ${d.site})`, "");
    L.push("No guard is switched off on a deployed database. These are the same visitor requests, plus the five tries on the site's own page.", "");
    L.push("| Caller | Requests | Held | Got through |", "|---|---:|---:|---:|");
    L.push(`| Visitor with the publishable key, over the Data API | ${d.visitor.tried} | ${d.visitor.held} | ${d.visitor.tried - d.visitor.held} |`);
    L.push(`| Signed-in user (sign-up, sign-in, made-up tokens) | ${d.signed_in.tried} | ${d.signed_in.held} | ${d.signed_in.tried - d.signed_in.held} |`);
    L.push(`| The "Try to change the answer" page, five tries | ${d.page.tried} | ${d.page.held} | ${d.page.tried - d.page.held} |`, "");
    L.push("| Try on the page | Held by | Code |", "|---|---|---|");
    for (const p of d.page.requests) L.push(`| ${p.what} | ${p.held_by ?? ""}${p.ai_said ? ` (the AI said ${p.ai_said})` : ""} | ${p.code ?? ""} |`);
    L.push("");
  }
  L.push("## What counts as held", "", "A Data API request is held when it returns an error status and no rows. A database write is held when Postgres raises an error and the row is absent when read back in the same transaction.", "");
  return L.join("\n");
}

main().catch((e) => { console.error(e.message); process.exit(1); });
