// Reads every JavaScript file the browser gets and looks for anything that should stay on the server: AWS access
// keys, private keys, IAM role ARNs, live API keys, and the names of server-only settings (a name in the browser
// bundle means server code was bundled for the browser). Runs against the live site in CI, or a local build.
//   node scripts/bundle-secrets.mjs --site https://third-strike.amplify.app
//   node scripts/bundle-secrets.mjs --dir .next/static
//   add --notice "Browser bundle on production" to print the result as a GitHub annotation (an error when anything is found)
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const PAGES = ["/", "/check", "/org/sample", "/tour", "/learn", "/proof", "/proof/method", "/change-the-answer", "/bring-your-list", "/for-districts", "/developers", "/stack", "/about", "/status"];
const SERVER_ONLY = ["VISITOR_SALT", "REMINDER_ROLE_ARN", "REMINDER_ENV", "GUARDRAIL_ID", "GUARDRAIL_VERSION", "AI_MODEL_REFEREE", "AI_MODEL_DEBATE", "BEDROCK_REGION", "AI_NAME_READER"];
const PATTERNS = [
  ["AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["IAM role ARN", /arn:aws:iam::\d{12}:role\//],
  ["live API key", /\bts_live_[0-9a-f]{8}_[A-Za-z0-9_-]{20,}/],
  ...SERVER_ONLY.map((n) => [`server-only setting ${n}`, new RegExp(`\\b${n}\\b`)]),
];
if (process.env.VISITOR_SALT) PATTERNS.push(["the visitor salt's value", new RegExp(process.env.VISITOR_SALT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))]);

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const site = arg("--site")?.replace(/\/$/, "");
const dir = arg("--dir");
const notice = arg("--notice");
const UA = { "user-agent": "third-strike-bundle-check/1.0" };

async function fromSite() {
  const urls = new Set();
  for (const p of PAGES) {
    const html = await (await fetch(site + p, { headers: UA })).text();
    for (const m of html.matchAll(/["'(](\/_next\/static\/[^"'()\s]+?\.js)/g)) urls.add(m[1]);
  }
  const files = [];
  for (const u of urls) files.push({ name: u, text: await (await fetch(site + u, { headers: UA })).text() });
  return files;
}

async function fromDir(d) {
  const out = [];
  for (const e of await readdir(d, { recursive: true, withFileTypes: true })) {
    if (e.isFile() && e.name.endsWith(".js")) {
      const p = join(e.parentPath ?? e.path, e.name);
      out.push({ name: p, text: await readFile(p, "utf8") });
    }
  }
  return out;
}

if (!site && !dir) {
  console.error("Pass --site <url> or --dir <folder>.");
  process.exit(2);
}
const files = site ? await fromSite() : await fromDir(dir);
if (!files.length) {
  console.error("No JavaScript files found, so nothing was checked.");
  if (notice) console.log(`::error title=${notice}::No JavaScript files found, so nothing was checked.`);
  process.exit(2);
}
const hits = [];
for (const f of files) for (const [label, re] of PATTERNS) if (re.test(f.text)) hits.push(`${label} in ${f.name}`);
const bytes = files.reduce((n, f) => n + f.text.length, 0);
console.log(`Read ${files.length} browser JavaScript files (${(bytes / 1024).toFixed(0)} KB) from ${site ?? dir} for ${PATTERNS.length} patterns.`);
const read = `Read ${files.length} browser JavaScript files (${(bytes / 1024).toFixed(0)} KB) for ${PATTERNS.length} patterns.`;
if (hits.length) {
  for (const h of hits) console.log(`FOUND ${h}`);
  if (notice) console.log(`::error title=${notice}::${read} Found ${hits.length}: ${hits.slice(0, 5).join("; ")}.`);
  process.exit(1);
}
console.log("Nothing that belongs on the server is in the browser bundle.");
if (notice) console.log(`::notice title=${notice}::${read} None found.`);
