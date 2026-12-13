// Captures real screenshots of the running site for the Stack page and the README.
// Usage: node scripts/shots.mjs [base-url]   (default http://localhost:3000)
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { Browser, sleep } = await import(pathToFileURL(join(homedir(), ".claude/skills/design-taste-frontend/scripts/lib/cdp.mjs")).href);
const base = process.argv[2] ?? "http://localhost:3000";
const out = "public/shots";
mkdirSync(out, { recursive: true });

const browser = await Browser.launch({ width: 1440, height: 900 });
async function shot(name, path, selector, { width = 1440, height = 900, pad = 24, wait = 1200, before } = {}) {
  const page = await browser.newPage({ width, height, dsf: 2 });
  await page.goto(base + path, { settleMs: wait });
  if (before) { await page.eval(before); await sleep(wait); }
  const r = await page.eval((sel) => {
    document.querySelectorAll("[data-reveal]").forEach((e) => (e.dataset.shown = ""));
    const el = document.querySelector(sel);
    el.scrollIntoView({ block: "start" });
    const b = el.getBoundingClientRect();
    return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height };
  }, selector);
  await sleep(500);
  await page.screenshot({
    path: join(out, `${name}.jpg`), format: "jpeg", quality: 82,
    clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: Math.min(r.h, 1400) + pad * 2, scale: 1 },
  });
  await page.close();
  console.log("saved", name, Math.round(r.w), "x", Math.round(r.h));
}

await shot("carbon-card", "/org/sample", ".stack");
await shot("second-opinion", "/org/sample", "#second-opinion", { height: 1700, wait: 2000 });
await shot("search", "/check", "main", {
  before: `(() => { const i = document.querySelector('input[role="combobox"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'little league warner'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`,
  wait: 1500,
});
await shot("timeline", "/org/sample", ".timeline");
await browser.close();
