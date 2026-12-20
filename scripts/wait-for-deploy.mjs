// Waits until the live site was built from the same source as this checkout (GET /api/version), so tests that run
// right after a push test the new code, not the deployment before it. Gives up after --minutes and says so.
//   node scripts/wait-for-deploy.mjs --site https://third-strike.amplify.app --minutes 20
import { sourceHash } from "./source-hash.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const site = arg("--site", "https://third-strike.amplify.app").replace(/\/$/, "");
const minutes = Number(arg("--minutes", "20"));
const want = sourceHash();
const until = Date.now() + minutes * 60_000;
let live = null;
for (;;) {
  try {
    const r = await fetch(`${site}/api/version`, { headers: { "user-agent": "third-strike-wait-for-deploy/1.0" }, cache: "no-store" });
    live = r.ok ? (await r.json()).source : null;
  } catch { live = null; }
  if (live === want) {
    console.log(`::notice title=Deployment::The live site was built from this source (${want}).`);
    process.exit(0);
  }
  if (Date.now() > until) break;
  console.log(`Live source ${live ?? "unknown"}, this checkout ${want}; checking again in 30 s.`);
  await new Promise((r) => setTimeout(r, 30_000));
}
console.log(`::warning title=Deployment::After ${minutes} minutes the live site still runs other source (${live ?? "unknown"}, this checkout ${want}), so these tests check the deployment that is live.`);
