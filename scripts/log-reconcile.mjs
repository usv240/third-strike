// Makes two database tries on "Try to change the answer" and reads each one three ways: the reply the page got, its
// line in the site's runtime log in Amazon CloudWatch (found by request id), and the row Postgres stored (read back
// by log number in a separate request). "changed" in that row is a column Postgres computes itself, so the database
// side does not come from the app's own reply. Needs AWS credentials that can read the environment's runtime log.
//   node scripts/log-reconcile.mjs --site https://third-strike.amplify.app --env production
import { execFileSync } from "node:child_process";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const site = arg("--site", "https://third-strike.amplify.app").replace(/\/$/, "");
const env = arg("--env", "production");
const group = `/aws/amplifygen3/third-strike/${env}/runtime-logs.local`;
const UA = "third-strike-log-reconcile/1.0";
const start = Date.now() - 60_000;

const tries = [];
for (const attack of ["overwrite", "move_date"]) {
  const r = await fetch(`${site}/api/app/tamper`, { method: "POST", headers: { "content-type": "application/json", "user-agent": UA }, body: JSON.stringify({ attack }) });
  const j = await r.json();
  if (!j.attempt?.request_id) {
    console.log(`::error title=Logs on ${env}::The ${attack} try came back without a request id (${r.status}${j.note ? `, ${j.note}` : ""}), so nothing could be matched.`);
    process.exit(1);
  }
  tries.push({ attack, id: j.attempt.request_id, log_id: j.attempt.log_id, held_by: j.attempt.held_by, code: j.attempt.code, changed: j.attempt.changed });
}

function logged() {
  const out = execFileSync("aws", ["logs", "filter-log-events", "--log-group-name", group, "--start-time", String(start), "--filter-pattern", '"tamper_try"', "--output", "json", "--region", "us-east-1"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const lines = [];
  // Each event is Amplify's JSON envelope (timestamp, level, message, requestId); our line is its message.
  for (const e of JSON.parse(out).events ?? []) {
    try {
      const outer = JSON.parse(e.message);
      const inner = JSON.parse(outer.message);
      if (inner.ev === "tamper_try") lines.push({ ...inner, amplify_request: outer.requestId ?? null });
    } catch { /* a line in another shape is skipped */ }
  }
  return lines;
}

let found = [];
for (let wait = 0; wait <= 150; wait += 10) {
  const lines = logged();
  found = tries.map((t) => ({ t, line: lines.find((l) => l.request_id === t.id) ?? null }));
  if (found.every((f) => f.line)) break;
  await new Promise((r) => setTimeout(r, 10_000));
}

async function stored(logId) {
  const r = await fetch(`${site}/api/app/tamper?log=${logId}`, { headers: { "user-agent": UA }, cache: "no-store" });
  return r.ok ? (await r.json()).stored : null;
}

let bad = 0;
for (const { t, line } of found) {
  const row = Number.isSafeInteger(t.log_id) ? await stored(t.log_id) : null;
  const agree = (x) => x && x.held_by === t.held_by && (x.code ?? null) === (t.code ?? null) && x.changed === t.changed;
  const same = agree(line) && agree(row) && line.log_id === t.log_id;
  if (!same) bad += 1;
  console.log(
    `${same ? "AGREE" : "DIFFERENT"} ${t.attack} ${t.id}: page held_by=${t.held_by} code=${t.code} changed=${t.changed} log=${t.log_id}; ` +
      `CloudWatch ${line ? `held_by=${line.held_by} code=${line.code} changed=${line.changed} log=${line.log_id}, Amplify request ${line.amplify_request}` : "has no line yet"}; ` +
      `database ${row ? `held_by=${row.held_by} code=${row.code} changed=${row.changed} at ${row.recorded_at}` : "has no row"}`,
  );
}
const summary = `${found.length - bad} of ${found.length} tries agreed three ways: the reply on the page, its line in CloudWatch by request id, and the row Postgres stored (held by, code, changed).`;
console.log(bad ? `::error title=Logs on ${env}::${summary}` : `::notice title=Logs on ${env}::${summary}`);
process.exit(bad ? 1 : 0);
