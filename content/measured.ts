// The "Measured" block on /proof: every figure with its sample, its date and the command that printed it.
// Nothing is typed in here twice. The figures are read from the same files the other pages and the documents use:
// content/stats.ts (the back-tests and the second-source check), content/roles-check.json (the database guard),
// content/load-test.json (the load run) and content/running-cost.json (this month's use). The one exception is the
// live site's reading against its own targets, which no data file holds because /status reads it as it loads: it is
// copied once below from docs/OBSERVABILITY.md, and tests/unit/measured.test.ts holds it to that document.
import LOAD from "./load-test.json";
import ROLES from "./roles-check.json";
import RUNNING from "./running-cost.json";
import { STATS, fmt, headline, pct, range95 } from "./stats";
import { longDate } from "@/lib/format";

/** The live site against its own targets, as the Status page read on this day (docs/OBSERVABILITY.md, "The last reading"). */
export const LIVE_READING = {
  on: "2026-12-27",
  days: 30,
  noError: { reading: "99.58", target: "99.5", errors: 25, requests: 5934, inOneHalfHour: 23 },
  underOneSecond: { reading: "94.19", target: "95" },
} as const;

export type Measure = {
  /** What was measured, as a short label. */
  what: string;
  /** The result, with its count. */
  figure: string;
  /** The 95% range of a share, for the figures that are a share of groups. */
  range?: string;
  /** What it was counted over. */
  sample: string;
  /** The day of the run, or the IRS file and the window the outcomes were read over. */
  date: string;
  /** The command that prints it, or the page that shows it. */
  command: string;
  /** Set when the figure is read from a page of the site and not printed by a command. */
  href?: string;
  /** Set on a figure that fell short of its own target. */
  miss?: string;
};

const share = (n: number, of: number) => `${pct(n, of)}% (${fmt(n)} of ${fmt(of)})`;

const range = (n: number, of: number) => {
  const r = range95(n, of);
  return `${r.low}% to ${r.high}%`;
};
const underTarget = (x: { reading: string; target: string }) => (Number(x.reading) < Number(x.target) ? "Under its target" : undefined);

export function measured(): Measure[] {
  const h = headline();
  const [a, b] = STATS.backtest;
  const on = ROLES.local.server.guard_on;
  const off = ROLES.local.server.guard_off;
  const x = STATS.crosscheck;
  const top = LOAD.repeat.steps[LOAD.repeat.steps.length - 1];
  const cold = LOAD.cold.steps[LOAD.cold.steps.length - 1];
  const r = LIVE_READING;
  const firstTest = `IRS files of ${a.snapshot}, outcomes read ${a.window}`;
  const guardRun = `${longDate(ROLES.local.ran_on)}, on the local stack, inside transactions that are rolled back`;
  return [
    {
      what: "Georgia cancellations that were on Third Strike's list first",
      figure: share(h.found.n, h.found.of),
      range: range(h.found.n, h.found.of),
      sample: `Every Georgia group the IRS cancelled in the year after the ${a.snapshot} file`,
      date: firstTest,
      command: "python -I pipeline/analysis/backtest_ab.py <data>",
    },
    {
      what: "The same cancellations found by the usual three-year count",
      figure: share(h.usual.n, h.usual.of),
      range: range(h.usual.n, h.usual.of),
      sample: "The same cancelled groups",
      date: firstTest,
      command: "python -I pipeline/analysis/baseline_naive.py <data>",
    },
    {
      what: "Flagged groups that were later cancelled",
      figure: share(h.right.n, h.right.of),
      range: range(h.right.n, h.right.of),
      sample: `Every group Third Strike flagged on the ${a.snapshot} file`,
      date: firstTest,
      command: "python -I pipeline/analysis/backtest_ab.py <data>",
    },
    {
      what: "Flagged groups that then filed in time",
      figure: share(a.filedA, a.flaggedA),
      range: range(a.filedA, a.flaggedA),
      sample: "The flagged groups that had filed a yearly form before",
      date: firstTest,
      command: "python -I pipeline/analysis/backtest_ab.py <data>",
    },
    {
      what: "The second test, a year later",
      figure: share(b.caught, b.revoked),
      range: range(b.caught, b.revoked),
      sample: `Every Georgia group the IRS cancelled after the ${b.snapshot} file`,
      date: `IRS files of ${b.snapshot}, outcomes read ${b.window}`,
      command: "python -I pipeline/analysis/backtest_ab.py <data>",
    },
    {
      what: "Wrong answers stored with the database guard on",
      figure: `${fmt(on.wrong_stored)} of ${fmt(on.wrong_tried)}`,
      sample: `Three wrong answers for each of ${fmt(ROLES.local.groups)} Georgia groups`,
      date: guardRun,
      command: "node scripts/roles-check.mjs --local",
    },
    {
      what: "Wrong answers stored with the guard switched off on a test copy",
      figure: `${fmt(off.wrong_stored)} of ${fmt(off.wrong_tried)}`,
      sample: "The same wrong answers for the same groups",
      date: guardRun,
      command: "node scripts/roles-check.mjs --local",
    },
    {
      what: "Groups whose latest tax year matches a second source",
      figure: `${fmt(x.bmf.agree)} of ${fmt(x.n)}`,
      sample: `${fmt(x.n)} groups drawn from the live database by a fixed seed, checked against ProPublica's Nonprofit Explorer. The other ${fmt(x.bmf.oursNewer)} are newer here`,
      date: x.checked,
      command: "python -I pipeline/analysis/crosscheck_propublica.py SAMPLE.csv CACHE_DIR OUT_DIR",
    },
    {
      what: `Load, ${fmt(top.concurrency)} visitors at once, popular groups, answered from the edge cache`,
      figure: `${fmt(top.rps)} replies a second, half within ${fmt(top.p50)} ms, ${top.errors === 0 ? "no errors" : `${fmt(top.errors)} errors`}`,
      sample: `${fmt(top.requests)} requests in ${LOAD.repeat.seconds_per_step} seconds to ${LOAD.repeat.target}`,
      date: longDate(LOAD.repeat.ran_on),
      command: "node scripts/load-test.mjs",
    },
    {
      what: `Load, ${fmt(cold.concurrency)} visitors at once, each asking for a different group`,
      figure: `${fmt(cold.rps)} replies a second; ${fmt(cold.errors)} of ${fmt(cold.requests)} said "resting, try again"`,
      sample: `The free plan's limit, found on purpose: 95 in 100 replies within ${(cold.p95 / 1000).toFixed(1)} seconds`,
      date: longDate(LOAD.cold.ran_on),
      command: "node scripts/load-test.mjs",
    },
    {
      what: "Database compute used this month",
      figure: `${RUNNING.bcu_hours} of ${fmt(RUNNING.bcu_free)} free BCU-hours`,
      sample: "The live site and its preview copy together, on the free plan",
      date: longDate(RUNNING.as_of.slice(0, 10)),
      command: "node scripts/cost.mjs",
    },
    {
      what: "API requests answered without a server error",
      figure: `${r.noError.reading}% against a target of ${r.noError.target}%`,
      sample: `${fmt(r.noError.errors)} server errors in ${fmt(r.noError.requests)} requests to the live site over ${r.days} days`,
      date: longDate(r.on),
      command: "Read from the Status page",
      href: "/status",
      miss: underTarget(r.noError),
    },
    {
      what: "API requests answered in under one second",
      figure: `${r.underOneSecond.reading}% against a target of ${r.underOneSecond.target}%`,
      sample: "API requests to the live site",
      date: longDate(r.on),
      command: "Read from the Status page",
      href: "/status",
      miss: underTarget(r.underOneSecond),
    },
  ];
}
