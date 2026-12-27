// The promotion gate's decisions, with nothing that touches the network or a shell, so each one has a unit test
// (tests/unit/promotion-gate.test.ts). scripts/promotion-gate.mjs does the fetching and runs the commands.
//
// What the gate is: production stops promoting a new build by itself, so a new build waits at its own address. The
// gate asks that address five things, and promotes the build only when all five hold. What it is not: it moves no
// traffic in steps, it does not change the database, and it does not undo a migration. A migration in the build has
// already run on the production database by the time the gate asks its first question.

/** The fewest sample groups a build may flag and the IRS then cancelled, and the lowest share. Measured on
 *  December 25, 2026 by running lib/backtest.ts over lib/backtest-set.json (tests/unit/backtest.test.ts holds it). */
export const FLOOR = Object.freeze({ sample: 200, cancelled: 126, agreement_percent: 63 });

export const CHECKS = Object.freeze(["source", "backtest", "tries", "api", "browser"]);

const FLAGS = new Set(["deploy", "promote", "skip-api", "skip-browser", "auto-promote-off", "json", "help"]);
const VALUES = new Set(["url", "id", "env", "site", "out", "minutes"]);

/** Command line words into options. An unknown word is an error: a typo must never read as "promote". */
export function parseArgs(argv) {
  const o = { env: "production", site: "https://third-strike.amplify.app", out: "pipeline/eval/promotion-gate.json", minutes: 20, deploy: false, promote: false, skipApi: false, skipBrowser: false, autoPromoteOff: false, json: false, help: false, url: null, id: null };
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (!word.startsWith("--")) throw new Error(`Not understood: ${word}`);
    const name = word.slice(2);
    const key = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (FLAGS.has(name)) o[key] = true;
    else if (VALUES.has(name)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`--${name} needs a value`);
      o[key] = name === "minutes" ? Number(v) : v;
    } else throw new Error(`Not understood: ${word}`);
  }
  if (!(o.minutes > 0)) throw new Error("--minutes must be a number above 0");
  if (o.url) o.url = cleanUrl(o.url);
  o.site = cleanUrl(o.site);
  if (!/^[A-Za-z0-9_-]+$/.test(o.env)) throw new Error("--env must be an environment name");
  if (o.id && !/^[A-Za-z0-9_-]+$/.test(o.id)) throw new Error("--id must be a deployment id");
  if (!o.help) {
    if (!o.deploy && !o.url) throw new Error("Give --url <the build's own address>, or --deploy to make a new build.");
    if (o.deploy && (o.url || o.id)) throw new Error("--deploy finds the new build by itself; leave --url and --id off.");
    if (o.promote && !o.deploy && !o.id) throw new Error("--promote needs --id <deployment id> beside --url.");
    if (o.promote && (o.skipApi || o.skipBrowser)) throw new Error("A build is promoted only when every check ran; leave the --skip flags off with --promote.");
    if (o.url && sameHost(o.url, o.site)) throw new Error("--url is the address visitors use. Give the build's own address.");
  }
  return o;
}

export function cleanUrl(u) {
  const url = new URL(u);
  if (url.protocol !== "https:" && !/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) throw new Error(`${u} must be an https address`);
  return `${url.protocol}//${url.host}`;
}

const sameHost = (a, b) => new URL(a).host === new URL(b).host;

/** Finds, at any depth, the first value whose key matches. `aws amplifygen3 ... --output json` nests its fields. */
export function findKey(value, pattern, depth = 0) {
  if (!value || typeof value !== "object" || depth > 6) return undefined;
  for (const [k, v] of Object.entries(value)) if (pattern.test(k) && (v === null || typeof v !== "object")) return v;
  for (const v of Object.values(value)) {
    const hit = findKey(v, pattern, depth + 1);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/** Whether `env get --output json` says a new build waits to be promoted: true, false, or null when it does not say. */
export function autoPromoteIsOff(envJson) {
  const v = findKey(envJson, /auto.?promot/i);
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return !v;
  const s = String(v).toLowerCase();
  if (/^(disabled?|off|false|manual)$/.test(s)) return true;
  if (/^(enabled?|on|true|auto(matic)?)$/.test(s)) return false;
  return null;
}

/** The rows of `deployment list --output json`, whatever the list is called, as { id, url, env, status, created, active }. */
export function deployments(listJson) {
  const rows = Array.isArray(listJson) ? listJson : Object.values(listJson ?? {}).find((v) => Array.isArray(v)) ?? [];
  const pick = (row, patterns) => {
    for (const p of patterns) {
      const k = Object.keys(row).find((key) => p.test(key));
      if (k !== undefined && row[k] !== null && row[k] !== undefined) return row[k];
    }
    return null;
  };
  return rows.filter((r) => r && typeof r === "object").map((r) => {
    const url = pick(r, [/^deployment.?url$/i, /^url$/i, /url/i]);
    return {
      id: String(pick(r, [/^deployment.?id$/i, /^id$/i]) ?? ""),
      url: url ? cleanUrl(/^https?:/.test(String(url)) ? String(url) : `https://${url}`) : null,
      env: String(pick(r, [/^environment(.?name)?$/i, /^env$/i]) ?? ""),
      status: String(pick(r, [/^status$/i, /status/i]) ?? ""),
      created: String(pick(r, [/^created.?at$/i, /created/i]) ?? ""),
      active: pick(r, [/^active$/i, /^is.?active$/i]) === true,
    };
  }).filter((d) => d.id);
}

/** Builds that could be the one just made: this environment's, finished, not the one visitors have. Newest first. */
export function waiting(list, env) {
  return list
    .filter((d) => d.url && !d.active && /succe/i.test(d.status) && (!d.env || d.env.toLowerCase() === env.toLowerCase()))
    .sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
}

/** The gate's answer. `checks` maps each name in CHECKS to { ok, text }, or leaves it out when it was not run. */
export function decide(checks) {
  const lines = CHECKS.map((name) => {
    const c = checks[name];
    return c ? { name, ok: c.ok === true, ran: true, text: c.text } : { name, ok: false, ran: false, text: "not run" };
  });
  const held = lines.filter((l) => !l.ok).map((l) => `${l.name}: ${l.text}`);
  return { promote: held.length === 0, lines, held };
}

/** The back-test a build answered with, held against the floor. */
export function backtestCheck(answer, floor = FLOOR) {
  const n = (v) => (Number.isInteger(v) ? v : null);
  const sample = n(answer?.sample), flagged = n(answer?.flagged), cancelled = n(answer?.cancelled);
  if (sample === null || flagged === null || cancelled === null) return { ok: false, text: "the build did not answer /api/app/backtest with counts" };
  const percent = flagged ? Math.round((100 * cancelled) / flagged) : 0;
  const said = `flagged ${flagged} of ${sample} sample groups; the IRS cancelled ${cancelled} of them (${percent}%)`;
  if (sample !== floor.sample) return { ok: false, text: `${said}; the sample should hold ${floor.sample} groups` };
  if (cancelled < floor.cancelled) return { ok: false, text: `${said}; the floor is ${floor.cancelled} cancelled` };
  if (percent < floor.agreement_percent) return { ok: false, text: `${said}; the floor is ${floor.agreement_percent}%` };
  return { ok: true, text: said };
}

/** Whether the build at the address was made from this checkout. */
export function sourceCheck(served, want) {
  if (!served) return { ok: false, text: "the build did not say which source it was made from" };
  return served === want ? { ok: true, text: `built from this source (${want})` } : { ok: false, text: `built from other source (${served}; this checkout is ${want})` };
}

/** The last line of a command's output that says something, for the record. */
export function lastLine(output) {
  const lines = String(output ?? "").split(/\r?\n/).map((l) => l.replace(/\u001b\[[0-9;]*m/g, "").trim()).filter(Boolean);
  return (lines[lines.length - 1] ?? "").slice(0, 200);
}

/** A command's result as a check. */
export function commandCheck(result, passText) {
  if (result.code === 0) return { ok: true, text: passText ?? (lastLine(result.stdout) || "passed") };
  return { ok: false, text: lastLine(result.stderr) || lastLine(result.stdout) || `stopped with code ${result.code}` };
}

/** What is kept of one gate run: pipeline/eval/promotion-gate.json, which /status reads. */
export function record({ at, env, id, url, source, backtest, decision, promoted, serving }) {
  return {
    at,
    environment: env,
    deployment_id: id ?? null,
    address: url,
    source,
    floor: FLOOR,
    backtest: backtest ? { sample: backtest.sample, flagged: backtest.flagged, cancelled: backtest.cancelled, agreement_percent: backtest.agreement_percent ?? null } : null,
    checks: decision.lines.map(({ name, ok, ran, text }) => ({ name, ok, ran, text })),
    passed: decision.promote,
    promoted: promoted === true,
    // After a promotion: whether the address visitors use answered with this build's source.
    serving: serving ?? null,
  };
}

/** One line for the terminal and for a GitHub notice. */
export function summaryLine(r) {
  const held = r.checks.filter((c) => !c.ok);
  const what = r.promoted ? "promoted" : r.passed ? "passed every check and was not promoted (no --promote)" : `held back: ${held.map((c) => `${c.name} (${c.text})`).join("; ")}`;
  return `Promotion gate, build ${r.source ?? "unknown"}${r.deployment_id ? ` (${r.deployment_id})` : ""}: ${what}.`;
}
