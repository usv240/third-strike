#!/usr/bin/env node
// Load test: more and more visitors at once, each asking in a loop for what a treasurer asks for in a deadline week:
// a group's page, a search, the home page and the version API. Every reply is timed and counted.
//   node scripts/load-test.mjs --site https://preview-tdma--third-strike.amplify.app [--steps 10,25,50,100] [--seconds 20] [--cold] [--write]
// --cold asks for about 900 different groups and their names, so almost nothing comes from the cache: the worst case,
// where every request renders on the server and reads Postgres.
// --write saves the result to content/load-test.json, which the Status page shows. Node 22, no dependencies.
import { readFileSync, writeFileSync } from "node:fs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const site = arg("site", "https://preview-tdma--third-strike.amplify.app").replace(/\/$/, "");
const steps = arg("steps", "10,25,50,100").split(",").map(Number);
const seconds = Number(arg("seconds", "20"));
const UA = { "user-agent": "third-strike-load-test/1.0" };

// Real Georgia groups with a year or two missing, and the words people type into the search box.
const EINS = "010584930,010594994,010595845,010662680,010673023,010693515,010698118,010712504,010721612,010740786,010745579,010746157,010869706,010932365,010949331,010957256,020541872,020548335,020553205,020558502".split(",");
const WORDS = ["oak grove pta", "lakeside band boosters", "lincoln elementary pta", "central high booster", "youth soccer", "little league", "pto", "decatur education foundation", "smyrna", "athens pta"];
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const cold = process.argv.includes("--cold");
if (cold) {
  // Every preset's groups: real EINs and names, each asked for once or twice in a run.
  EINS.length = 0; WORDS.length = 0;
  for (const id of ["ga-pta", "metro-boosters", "youth-leagues", "new-groups", "tx-boosters", "messy"]) {
    const r = await fetch(`${site}/api/app/presets/${id}`, { headers: UA });
    if (!r.ok) continue;
    for (const row of (await r.json()).rows) { if (/^\d{9}$/.test(row.ein)) EINS.push(row.ein); WORDS.push(`${row.name} ${row.city}`.slice(0, 60)); }
  }
  console.log(`cold run: ${EINS.length} groups, ${WORDS.length} names`);
}
const next = () => {
  const r = Math.random();
  if (r < 0.5) return { kind: "group page", url: `/org/${pickOne(EINS)}` };
  if (r < 0.8) return { kind: "search", url: `/api/app/search?q=${encodeURIComponent(pickOne(WORDS))}` };
  if (r < 0.95) return { kind: "home page", url: "/" };
  return { kind: "version API", url: "/api/version" };
};

const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0);

async function step(concurrency) {
  const times = [];
  const kinds = {};
  let errors = 0, hits = 0;
  const codes = {};
  const end = Date.now() + seconds * 1000;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (Date.now() < end) {
      const { kind, url } = next();
      const t0 = performance.now();
      try {
        const r = await fetch(site + url, { headers: UA });
        await r.arrayBuffer();
        const ms = performance.now() - t0;
        times.push(ms);
        (kinds[kind] ??= []).push(ms);
        if (r.status >= 500 || r.status === 429 || r.status === 403) { errors++; codes[r.status] = (codes[r.status] ?? 0) + 1; }
        if (/hit/i.test(r.headers.get("x-amplify-cache") ?? r.headers.get("x-cache") ?? "")) hits++;
      } catch (e) {
        errors++;
        const k = e?.cause?.code ?? "network";
        codes[k] = (codes[k] ?? 0) + 1;
      }
    }
  }));
  times.sort((a, b) => a - b);
  const r = (v) => Math.round(v);
  return {
    concurrency,
    requests: times.length + 0,
    rps: r(times.length / seconds),
    p50: r(pct(times, 0.5)), p95: r(pct(times, 0.95)), p99: r(pct(times, 0.99)),
    errors,
    error_codes: codes,
    cache_hits: times.length ? Math.round((100 * hits) / times.length) : 0,
    by_kind: Object.fromEntries(Object.entries(kinds).map(([k, v]) => { v.sort((a, b) => a - b); return [k, { n: v.length, p50: r(pct(v, 0.5)), p95: r(pct(v, 0.95)) }]; })),
  };
}

const out = [];
for (const c of steps) {
  const s = await step(c);
  out.push(s);
  console.log(`${String(c).padStart(4)} at once: ${s.rps} req/s, median ${s.p50} ms, p95 ${s.p95} ms, p99 ${s.p99} ms, ${s.errors} errors, ${s.cache_hits}% from the edge cache${s.errors ? ` (${JSON.stringify(s.error_codes)})` : ""}`);
  for (const [k, v] of Object.entries(s.by_kind)) console.log(`       ${k.padEnd(12)} ${String(v.n).padStart(6)}  median ${v.p50} ms  p95 ${v.p95} ms`);
}
if (process.argv.includes("--write")) {
  // One file holds both runs: "repeat" (the groups and words people ask for again and again) and "cold" (every request
  // different). Each --write replaces only its own run.
  let file = {};
  try { file = JSON.parse(readFileSync("content/load-test.json", "utf8")); } catch {}
  const total = out.reduce((a, s) => a + s.requests, 0);
  const errs = out.reduce((a, s) => a + s.errors, 0);
  const top = out[out.length - 1];
  file[cold ? "cold" : "repeat"] = {
    ran_on: new Date().toISOString().slice(0, 10),
    target: new URL(site).host.startsWith("preview") ? "the preview copy of the site (same code, same free plan)" : "the production site",
    seconds_per_step: seconds,
    steps: out,
    summary: `${total.toLocaleString("en-US")} requests in ${out.length} steps of ${seconds} seconds, ${errs === 0 ? "with no errors" : `${errs.toLocaleString("en-US")} answered "resting, try again"`}. At ${top.concurrency} visitors at once, half the replies came back within ${top.p50} ms and 95% within ${top.p95} ms.`,
  };
  writeFileSync("content/load-test.json", JSON.stringify(file, null, 2) + "\n");
  console.log("wrote content/load-test.json");
}
