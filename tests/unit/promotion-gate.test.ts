import { describe, expect, it, vi } from "vitest";
import { CHECKS, FLOOR, autoPromoteIsOff, backtestCheck, cleanUrl, commandCheck, decide, deployments, lastLine, parseArgs, record, sourceCheck, summaryLine, waiting } from "../../scripts/gate-lib.mjs";
import { gate } from "../../scripts/promotion-gate.mjs";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

const BUILD = "https://d-abc123.third-strike.amplify.app";
const SITE = "https://third-strike.amplify.app";
const GOOD = { sample: 200, flagged: 200, cancelled: 126, agreement_percent: 63 };

describe("the gate's command line", () => {
  it("needs a build address or --deploy", () => {
    expect(() => parseArgs([])).toThrow(/--url/);
  });

  it("never reads a typo as an instruction", () => {
    expect(() => parseArgs(["--url", BUILD, "--promot"])).toThrow(/Not understood/);
    expect(() => parseArgs(["--url", BUILD, "promote"])).toThrow(/Not understood/);
    expect(() => parseArgs(["--url"])).toThrow(/needs a value/);
    expect(() => parseArgs(["--url", "--promote"])).toThrow(/needs a value/);
  });

  it("checks only, unless it is told to promote", () => {
    const o = parseArgs(["--url", `${BUILD}/status?x=1`]);
    expect(o).toMatchObject({ url: BUILD, promote: false, deploy: false, env: "production", site: SITE, out: "pipeline/eval/promotion-gate.json" });
  });

  it("will not promote a build it cannot name", () => {
    expect(() => parseArgs(["--url", BUILD, "--promote"])).toThrow(/--id/);
    expect(parseArgs(["--url", BUILD, "--id", "d-abc123", "--promote"])).toMatchObject({ promote: true, id: "d-abc123" });
  });

  it("will not promote a build with a check left out", () => {
    expect(() => parseArgs(["--url", BUILD, "--id", "d-abc123", "--promote", "--skip-browser"])).toThrow(/every check/);
    expect(() => parseArgs(["--deploy", "--promote", "--skip-api"])).toThrow(/every check/);
    expect(parseArgs(["--url", BUILD, "--skip-browser"]).skipBrowser).toBe(true);
  });

  it("will not take the address visitors use as the build to check", () => {
    expect(() => parseArgs(["--url", SITE])).toThrow(/visitors/);
  });

  it("keeps --deploy apart from a build named by hand", () => {
    expect(() => parseArgs(["--deploy", "--url", BUILD])).toThrow(/leave --url/);
    expect(parseArgs(["--deploy"])).toMatchObject({ deploy: true, url: null });
  });

  it("takes https addresses only, apart from this machine", () => {
    expect(() => cleanUrl("http://example.com")).toThrow(/https/);
    expect(cleanUrl("http://localhost:3000/x")).toBe("http://localhost:3000");
    expect(() => parseArgs(["--url", BUILD, "--env", "prod; rm"])).toThrow(/environment name/);
    expect(() => parseArgs(["--url", BUILD, "--id", "a b"])).toThrow(/deployment id/);
  });
});

describe("reading the Amplify command line's JSON", () => {
  it("says whether a new build waits, and says nothing when it cannot tell", () => {
    expect(autoPromoteIsOff({ environment: { name: "production", autoPromote: false } })).toBe(true);
    expect(autoPromoteIsOff({ AutoPromote: "DISABLED" })).toBe(true);
    expect(autoPromoteIsOff({ settings: { auto_promote: "enabled" } })).toBe(false);
    expect(autoPromoteIsOff({ autoPromote: true })).toBe(false);
    expect(autoPromoteIsOff({ name: "production" })).toBeNull();
    expect(autoPromoteIsOff({ autoPromote: "sometimes" })).toBeNull();
    expect(autoPromoteIsOff(null)).toBeNull();
  });

  const list = {
    deployments: [
      { deploymentId: "d-live", environment: "production", status: "SUCCEEDED", createdAt: "2026-12-20T10:00:00Z", url: "https://d-live.third-strike.amplify.app", active: true },
      { deploymentId: "d-old", environment: "production", status: "SUCCEEDED", createdAt: "2026-12-10T10:00:00Z", url: "d-old.third-strike.amplify.app" },
      { deploymentId: "d-new", environment: "production", status: "SUCCEEDED", createdAt: "2026-12-25T10:00:00Z", url: "https://d-new.third-strike.amplify.app/" },
      { deploymentId: "d-bad", environment: "production", status: "FAILED", createdAt: "2026-12-25T11:00:00Z", url: "https://d-bad.third-strike.amplify.app" },
      { deploymentId: "d-prev", environment: "preview", status: "SUCCEEDED", createdAt: "2026-12-25T12:00:00Z", url: "https://d-prev.third-strike.amplify.app" },
    ],
  };

  it("lists builds whatever the list is called", () => {
    expect(deployments(list)).toHaveLength(5);
    expect(deployments(list.deployments)[1]).toMatchObject({ id: "d-old", url: "https://d-old.third-strike.amplify.app", active: false });
    expect(deployments({})).toEqual([]);
    expect(deployments(null)).toEqual([]);
  });

  it("offers only this environment's finished builds that visitors do not have, newest first", () => {
    expect(waiting(deployments(list), "production").map((d: { id: string }) => d.id)).toEqual(["d-new", "d-old"]);
  });
});

describe("the gate's decision", () => {
  const ok = { ok: true, text: "held" };
  const all = { source: ok, backtest: ok, tries: ok, api: ok, browser: ok };

  it("promotes only when all five checks held", () => {
    expect(CHECKS).toEqual(["source", "backtest", "tries", "api", "browser"]);
    expect(decide(all).promote).toBe(true);
    for (const name of CHECKS) {
      const d = decide({ ...all, [name]: { ok: false, text: "no" } });
      expect(d.promote).toBe(false);
      expect(d.held).toEqual([`${name}: no`]);
    }
  });

  it("counts a check that did not run as not held", () => {
    const d = decide({ source: ok, backtest: ok, tries: ok, api: ok });
    expect(d.promote).toBe(false);
    expect(d.lines[4]).toEqual({ name: "browser", ok: false, ran: false, text: "not run" });
    expect(decide({}).promote).toBe(false);
  });

  it("holds a build whose rule agrees less than the floor", () => {
    expect(backtestCheck(GOOD)).toMatchObject({ ok: true });
    expect(backtestCheck({ ...GOOD, cancelled: 125 })).toMatchObject({ ok: false, text: expect.stringContaining("the floor is 126 cancelled") });
    expect(backtestCheck({ sample: 200, flagged: 230, cancelled: 126 })).toMatchObject({ ok: false, text: expect.stringContaining("the floor is 63%") });
    expect(backtestCheck({ ...GOOD, sample: 199, flagged: 199 })).toMatchObject({ ok: false, text: expect.stringContaining("200 groups") });
    expect(backtestCheck(null).ok).toBe(false);
    expect(backtestCheck({ sample: "200", flagged: 200, cancelled: 126 }).ok).toBe(false);
    expect(FLOOR).toEqual({ sample: 200, cancelled: 126, agreement_percent: 63 });
  });

  it("holds a build made from other source", () => {
    expect(sourceCheck("abc", "abc").ok).toBe(true);
    expect(sourceCheck("abd", "abc")).toMatchObject({ ok: false, text: expect.stringContaining("other source") });
    expect(sourceCheck(null, "abc").ok).toBe(false);
  });

  it("reads a command's result", () => {
    expect(commandCheck({ code: 0, stdout: "x\n6 of 6 tries held on site\n\n", stderr: "" })).toEqual({ ok: true, text: "6 of 6 tries held on site" });
    expect(commandCheck({ code: 0, stdout: "", stderr: "" }, "API tests passed")).toEqual({ ok: true, text: "API tests passed" });
    expect(commandCheck({ code: 1, stdout: "3 failed", stderr: "" })).toEqual({ ok: false, text: "3 failed" });
    expect(commandCheck({ code: 2, stdout: "", stderr: "" })).toEqual({ ok: false, text: "stopped with code 2" });
    expect(lastLine("a\n\u001b[32m  b  \u001b[0m\n")).toBe("b");
  });

  it("keeps a record that says what happened and nothing more", () => {
    const d = decide({ ...all, browser: { ok: false, text: "2 failed" } });
    const r = record({ at: "2026-12-25T18:00:00.000Z", env: "production", id: "d-new", url: BUILD, source: "abc", backtest: GOOD, decision: d, promoted: false, serving: null });
    expect(r).toMatchObject({ environment: "production", deployment_id: "d-new", address: BUILD, source: "abc", floor: FLOOR, backtest: GOOD, passed: false, promoted: false, serving: null });
    expect(r.checks).toHaveLength(5);
    expect(summaryLine(r)).toBe("Promotion gate, build abc (d-new): held back: browser (2 failed).");
    expect(summaryLine({ ...r, passed: true, promoted: true, checks: [] })).toBe("Promotion gate, build abc (d-new): promoted.");
    expect(summaryLine({ ...r, passed: true, checks: [] })).toContain("was not promoted");
  });
});

/** A stand-in for the shell, the network, the clock and the disk. Nothing here leaves the test. */
function world(over: { source?: string | null; backtest?: unknown; fail?: string; env?: unknown; promoteCode?: number; liveSource?: string } = {}) {
  const ran: string[] = [];
  const asked: string[] = [];
  const written: Record<string, string> = {};
  const w = {
    ran, asked, written,
    run(cmd: string, args: string[], opts?: { env?: Record<string, string> }) {
      const line = [cmd, ...args].join(" ");
      ran.push(opts?.env ? `${Object.entries(opts.env).map(([k, v]) => `${k}=${v}`).join(" ")} ${line}` : line);
      if (line.startsWith("aws amplifygen3 env get")) return { code: 0, stdout: JSON.stringify(over.env ?? { autoPromote: false }), stderr: "" };
      if (line.startsWith("aws amplifygen3 deployment list")) {
        return { code: 0, stdout: JSON.stringify({ deployments: [
          { deploymentId: "d-live", environment: "production", status: "SUCCEEDED", createdAt: "2026-12-20T10:00:00Z", url: SITE.replace("third-strike", "d-live.third-strike"), active: true },
          { deploymentId: "d-abc123", environment: "production", status: "SUCCEEDED", createdAt: "2026-12-25T10:00:00Z", url: BUILD },
        ] }), stderr: "" };
      }
      if (line.startsWith("aws amplifygen3 deployment promote")) return { code: over.promoteCode ?? 0, stdout: "", stderr: over.promoteCode ? "cannot promote" : "" };
      if (over.fail && line.includes(over.fail)) return { code: 1, stdout: "", stderr: "1 failed" };
      return { code: 0, stdout: "6 of 6 tries held", stderr: "" };
    },
    async getJson(url: string) {
      asked.push(url);
      if (url.startsWith(`${SITE}/api/version`)) return { source: over.liveSource ?? "abc" };
      if (url.endsWith("/api/version")) return over.source === null ? null : { source: over.source ?? "abc" };
      if (url.endsWith("/api/app/backtest")) return over.backtest === undefined ? GOOD : over.backtest;
      return null;
    },
    sourceHash: () => "abc",
    now: () => "2026-12-25T18:00:00.000Z",
    sleep: async () => {},
    write(path: string, text: string) { written[path] = text; },
    log: () => {},
  };
  return w;
}
type World = Parameters<typeof gate>[1];
const run = (argv: string[], w: ReturnType<typeof world>) => gate(parseArgs(argv), w as unknown as World);
const changed = (w: ReturnType<typeof world>) => w.ran.filter((l) => /amplifygen3 (deploy\b|deployment promote|env edit)/.test(l));

describe("a gate run", () => {
  it("checks a waiting build and changes nothing without --promote", async () => {
    const w = world();
    const r = await run(["--url", BUILD, "--id", "d-abc123"], w);
    expect(r).toMatchObject({ ok: true, passed: true, promoted: false });
    expect(changed(w)).toEqual([]);
    expect(w.ran).toEqual([
      `node scripts/roles-check.mjs --site-only --site ${BUILD}`,
      `API_BASE=${BUILD} npm run test:api`,
      `BASE_URL=${BUILD} npx playwright test`,
    ]);
    expect(w.asked).toEqual([`${BUILD}/api/version`, `${BUILD}/api/app/backtest`]);
    expect(JSON.parse(w.written["pipeline/eval/promotion-gate.json"])).toMatchObject({ passed: true, promoted: false, deployment_id: "d-abc123" });
  });

  it("promotes the named build when all five checks held, and waits for visitors to have it", async () => {
    const w = world();
    const r = await run(["--url", BUILD, "--id", "d-abc123", "--promote"], w);
    expect(r).toMatchObject({ ok: true, passed: true, promoted: true, serving: true });
    expect(changed(w)).toEqual(["aws amplifygen3 deployment promote --id d-abc123 --env production"]);
    expect(w.ran.indexOf(changed(w)[0])).toBe(w.ran.length - 1);
  });

  it.each([
    ["the back-test is under the floor", { backtest: { ...GOOD, cancelled: 120 } }, "backtest"],
    ["the build does not answer the back-test", { backtest: null }, "backtest"],
    ["a try to change the answer got through", { fail: "roles-check" }, "tries"],
    ["an API test failed", { fail: "test:api" }, "api"],
    ["a browser test failed", { fail: "playwright" }, "browser"],
  ])("does not promote when %s", async (_what, over, name) => {
    const w = world(over);
    const r = await run(["--url", BUILD, "--id", "d-abc123", "--promote"], w);
    expect(r).toMatchObject({ ok: false, passed: false, promoted: false });
    expect(changed(w)).toEqual([]);
    expect(r.checks.filter((c: { ok: boolean }) => !c.ok).map((c: { name: string }) => c.name)).toEqual([name]);
    expect(JSON.parse(w.written["pipeline/eval/promotion-gate.json"]).promoted).toBe(false);
  });

  it("asks nothing more of a build made from other source", async () => {
    const w = world({ source: "zzz" });
    const r = await run(["--url", BUILD, "--id", "d-abc123", "--promote"], w);
    expect(r).toMatchObject({ ok: false, promoted: false });
    expect(w.ran).toEqual([]);
    expect(w.asked).toEqual([`${BUILD}/api/version`]);
    expect(r.checks.map((c: { ran: boolean }) => c.ran)).toEqual([true, false, false, false, false]);
  });

  it("says so when the promote command itself is refused", async () => {
    const w = world({ promoteCode: 249 });
    const r = await run(["--url", BUILD, "--id", "d-abc123", "--promote"], w);
    expect(r).toMatchObject({ ok: false, passed: true, promoted: false, serving: null });
  });

  it("records it when visitors still have the build before", async () => {
    const w = world({ liveSource: "old" });
    const r = await run(["--url", BUILD, "--id", "d-abc123", "--promote"], w);
    expect(r).toMatchObject({ promoted: true, serving: false });
    expect(w.asked.filter((u) => u.startsWith(`${SITE}/api/version`))).toHaveLength(18);
  });

  it("refuses to deploy while production promotes a new build by itself", async () => {
    const w = world({ env: { autoPromote: true } });
    await expect(run(["--deploy", "--promote"], w)).rejects.toThrow(/aws amplifygen3 env edit --auto-promote disable --env production/);
    expect(changed(w)).toEqual([]);
    expect(w.ran).toEqual(["aws amplifygen3 env get --env production --output json"]);
  });

  it("refuses to deploy when it cannot read the setting, unless the owner says it is off", async () => {
    const w = world({ env: { name: "production" } });
    await expect(run(["--deploy"], w)).rejects.toThrow(/--auto-promote-off/);
    expect(changed(w)).toEqual([]);
    const w2 = world({ env: { name: "production" } });
    const r = await run(["--deploy", "--auto-promote-off"], w2);
    expect(r).toMatchObject({ ok: true, deployment_id: "d-abc123", promoted: false });
    expect(changed(w2)).toEqual(["aws amplifygen3 deploy -e production"]);
  });

  it("deploys, finds the waiting build by its source, checks it and promotes it", async () => {
    const w = world();
    const r = await run(["--deploy", "--promote"], w);
    expect(r).toMatchObject({ ok: true, promoted: true, deployment_id: "d-abc123", address: BUILD });
    expect(changed(w)).toEqual(["aws amplifygen3 deploy -e production", "aws amplifygen3 deployment promote --id d-abc123 --env production"]);
    expect(w.ran.some((l) => l.includes("env edit"))).toBe(false);
  });

  it("stops when no waiting build answers with this checkout's source", async () => {
    const w = world({ source: "zzz" });
    await expect(run(["--deploy", "--promote"], w)).rejects.toThrow(/No waiting build/);
    expect(changed(w)).toEqual(["aws amplifygen3 deploy -e production"]);
  });
});

describe("the gate result the status page reads", () => {
  it("reads a record the gate wrote", async () => {
    const { readGate } = await import("@/lib/gate-result");
    const w = world();
    await run(["--url", BUILD, "--id", "d-abc123", "--promote"], w);
    const g = readGate(JSON.parse(w.written["pipeline/eval/promotion-gate.json"]));
    expect(g).toMatchObject({ at: "2026-12-25T18:00:00.000Z", source: "abc", deploymentId: "d-abc123", passed: true, promoted: true, backtest: { sample: 200, flagged: 200, cancelled: 126 } });
    expect(g?.checks).toHaveLength(5);
  });

  it("shows nothing for a file that is not a gate result", async () => {
    const { readGate } = await import("@/lib/gate-result");
    expect(readGate(null)).toBeNull();
    expect(readGate({ at: "yesterday", passed: true, promoted: false, checks: [] })).toBeNull();
    expect(readGate({ at: "2026-12-25T18:00:00Z", passed: "yes", promoted: false, checks: [] })).toBeNull();
    expect(readGate({ at: "2026-12-25T18:00:00Z", passed: true, promoted: false, checks: [{ name: "source" }] })).toBeNull();
  });

  it("shows nothing for a file that says a build was promoted while a check failed", async () => {
    const { readGate } = await import("@/lib/gate-result");
    const checks = [{ name: "source", ok: true, ran: true, text: "x" }, { name: "browser", ok: false, ran: true, text: "2 failed" }];
    expect(readGate({ at: "2026-12-25T18:00:00Z", passed: true, promoted: true, checks })).toBeNull();
    expect(readGate({ at: "2026-12-25T18:00:00Z", passed: false, promoted: true, checks: [] })).toBeNull();
    expect(readGate({ at: "2026-12-25T18:00:00Z", passed: false, promoted: false, checks })).toMatchObject({ passed: false, backtest: null });
  });
});
