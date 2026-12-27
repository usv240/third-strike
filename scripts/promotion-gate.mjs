// The promotion gate: a new build serves visitors only after it has answered at its own address.
//
// One time, by the owner (the gate never runs this itself):
//   aws amplifygen3 env edit --auto-promote disable --env production
// From then on a production deploy waits at its own address and the address visitors use keeps the build before it.
//
// Check a build that is already waiting (changes nothing):
//   node scripts/promotion-gate.mjs --url https://<the build's own address>
// Check it and, if every check holds, promote it:
//   node scripts/promotion-gate.mjs --url https://<the build's own address> --id <deployment id> --promote
// Make the build, find it, check it and promote it in one go:
//   node scripts/promotion-gate.mjs --deploy --promote
//
// The five checks, all asked of the build's own address:
//   source    GET /api/version says the build was made from this checkout
//   backtest  GET /api/app/backtest: the build's own date rule, run over the 200 group sample of the November 16,
//             2025 test, still flags at least 126 groups the IRS went on to cancel, and at least 63% of what it flags
//   tries     node scripts/roles-check.mjs --site-only: every try to change the answer is refused
//   api       npm run test:api
//   browser   npx playwright test
// The result is written to pipeline/eval/promotion-gate.json, which /status reads once it is pushed to main.
//
// What this does not do: it moves no traffic in steps, it does not change the database, and it does not undo a
// migration. The build is checked against the same production data visitors see, and a migration in the build has
// already run by the time the first check is asked.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { autoPromoteIsOff, backtestCheck, commandCheck, decide, deployments, parseArgs, record, sourceCheck, summaryLine, waiting } from "./gate-lib.mjs";
import { sourceHash } from "./source-hash.mjs";

const UA = { "user-agent": "third-strike-promotion-gate/1.0" };

/** The real world: a shell, the network, the clock and the disk. A test passes its own. */
export const real = {
  run(cmd, args, { env, show } = {}) {
    const r = spawnSync(cmd, args, { encoding: "utf8", shell: process.platform === "win32", env: { ...process.env, ...env }, stdio: show ? ["ignore", "inherit", "inherit"] : ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? (r.error ? String(r.error.message) : "") };
  },
  async getJson(url) {
    try {
      const r = await fetch(url, { headers: UA, cache: "no-store", signal: AbortSignal.timeout(20_000) });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  },
  sourceHash: () => sourceHash(),
  now: () => new Date().toISOString(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  write(path, text) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); },
  log: (line) => console.log(line),
};

const aws = (w, words) => w.run("aws", ["amplifygen3", ...words]);

function json(result, what) {
  if (result.code !== 0) throw new Error(`${what} stopped: ${(result.stderr || result.stdout).trim().split(/\r?\n/).pop() ?? `code ${result.code}`}`);
  try { return JSON.parse(result.stdout); } catch { throw new Error(`${what} did not answer with JSON`); }
}

/** Makes a new build that waits at its own address, and finds it. Refuses when a deploy would go straight to visitors. */
async function deployAndFind(o, w, want) {
  const off = autoPromoteIsOff(json(aws(w, ["env", "get", "--env", o.env, "--output", "json"]), "env get"));
  const once = `aws amplifygen3 env edit --auto-promote disable --env ${o.env}`;
  if (off === false) throw new Error(`Automatic promotion is on for ${o.env}, so a deploy would go straight to visitors. The owner turns it off once with: ${once}`);
  if (off === null && !o.autoPromoteOff) throw new Error(`Could not read whether automatic promotion is off for ${o.env}. Look at "aws amplifygen3 env get --env ${o.env}", and pass --auto-promote-off once it is. To turn it off: ${once}`);
  w.log(`Deploying to ${o.env}. Visitors keep the build they have until this one is promoted.`);
  const made = w.run("aws", ["amplifygen3", "deploy", "-e", o.env], { show: true });
  if (made.code !== 0) throw new Error(`deploy stopped with code ${made.code}`);
  const list = waiting(deployments(json(aws(w, ["deployment", "list", "--env", o.env, "--output", "json"]), "deployment list")), o.env);
  for (const d of list.slice(0, 5)) {
    if ((await w.getJson(`${d.url}/api/version`))?.source === want) return d;
  }
  throw new Error(`No waiting build of ${o.env} answers with this checkout's source (${want}). Find it with "aws amplifygen3 deployment list --env ${o.env}" and run the gate again with --url and --id.`);
}

/** Runs the gate. Returns the record it wrote; `ok` is whether the run ended the way it was asked to. */
export async function gate(o, w = real) {
  const want = w.sourceHash();
  let { url, id } = o;
  if (o.deploy) ({ url, id } = await deployAndFind(o, w, want));

  const checks = {};
  checks.source = sourceCheck((await w.getJson(`${url}/api/version`))?.source ?? null, want);
  let backtest = null;
  // A build made from other source is not the build this run is about, so nothing more is asked of it.
  if (checks.source.ok) {
    backtest = await w.getJson(`${url}/api/app/backtest`);
    checks.backtest = backtestCheck(backtest);
    checks.tries = commandCheck(w.run("node", ["scripts/roles-check.mjs", "--site-only", "--site", url]));
    if (!o.skipApi) checks.api = commandCheck(w.run("npm", ["run", "test:api"], { env: { API_BASE: url } }), "API tests passed");
    if (!o.skipBrowser) checks.browser = commandCheck(w.run("npx", ["playwright", "test"], { env: { BASE_URL: url } }), "browser tests passed");
  }
  const decision = decide(checks);

  let promoted = false;
  let serving = null;
  if (o.promote && decision.promote) {
    const moved = aws(w, ["deployment", "promote", "--id", id, "--env", o.env]);
    promoted = moved.code === 0;
    if (!promoted) decision.held.push(`promote: ${(moved.stderr || moved.stdout).trim().split(/\r?\n/).pop() || `code ${moved.code}`}`);
    // The address visitors use should answer with this build within a few seconds; give it three minutes.
    for (let i = 0; promoted && i < 18 && !serving; i++) {
      serving = (await w.getJson(`${o.site}/api/version?gate=${i}`))?.source === want;
      if (!serving) await w.sleep(10_000);
    }
  }

  const r = record({ at: w.now(), env: o.env, id, url, source: want, backtest, decision, promoted, serving });
  w.write(o.out, `${JSON.stringify(r, null, 2)}\n`);
  for (const l of decision.lines) w.log(`${l.ok ? "held  " : l.ran ? "FAILED" : "not run"} ${l.name.padEnd(8)} ${l.text}`);
  w.log(summaryLine(r));
  return { ...r, ok: o.promote ? promoted : decision.promote };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const o = parseArgs(process.argv.slice(2));
    if (o.help) {
      console.log("node scripts/promotion-gate.mjs --url <build address> [--id <deployment id> --promote] | --deploy [--promote]\n  [--env production] [--site https://third-strike.amplify.app] [--out pipeline/eval/promotion-gate.json]\n  [--skip-api] [--skip-browser] (not with --promote)  [--auto-promote-off] (with --deploy, when env get does not say)");
      process.exit(0);
    }
    const r = await gate(o);
    if (o.json) console.log(JSON.stringify(r));
    console.log(`${r.ok ? "::notice" : "::error"} title=Promotion gate::${summaryLine(r)}`);
    process.exit(r.ok ? 0 : 1);
  } catch (e) {
    console.error(`Promotion gate: ${e.message}`);
    process.exit(2);
  }
}
