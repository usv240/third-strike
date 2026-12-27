import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The figures the Status page adds on December 25, 2026: the last 7 days beside the 30 day targets, Amplify's own
// count of requests its Data API turned away (Backend4xxErrors), and the last good reading of the other site for the
// "Next release" row. The database, CloudWatch and the other site are stood in for.
const h = vi.hoisted(() => ({
  query: vi.fn(async (_text: string, _values?: unknown[]): Promise<unknown[]> => []),
  send: vi.fn(async (_command: { input: { MetricDataQueries?: { Id: string; Expression?: string }[] } }): Promise<unknown> => ({})),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: h.query, queryLong: h.query, queryWith: h.query, isTimeout: () => false }));
vi.mock("@aws-sdk/client-cloudwatch", () => {
  class Command { constructor(public input: unknown) {} }
  return { CloudWatchClient: class { send = h.send; }, GetMetricDataCommand: class extends Command {}, DescribeAlarmsCommand: class extends Command {} };
});

import { amplifyDay, backendSearch } from "@/lib/aws-metrics";
import { health } from "@/lib/service-health";
import { summaryOrLast } from "@/lib/release-summary";

const isBackend = (c: { input: { MetricDataQueries?: { Id: string; Expression?: string }[] } }) => !!c.input.MetricDataQueries?.some((q) => q.Expression);

beforeEach(() => {
  h.query.mockReset();
  h.query.mockImplementation(async () => []);
  h.send.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("what the Data API turned away", () => {
  it("is searched for by app and environment, with the branch left open", () => {
    const s = backendSearch("Backend4xxErrors", "third-strike", "production");
    expect(s).toBe(`SEARCH('{AWS/AmplifyGen3,AppName,Branch,EnvironmentName} MetricName="Backend4xxErrors" AppName="third-strike" EnvironmentName="production"', 'Sum', 3600)`);
    expect(s).not.toContain("Branch=");
    // Nothing but letters, digits, dashes and underscores reaches the search text.
    expect(backendSearch(`x" OR "y`, "a'b", "p)q")).toContain(`MetricName="xORy" AppName="ab" EnvironmentName="pq"`);
  });

  it("adds up every hour of every series Amplify returns", async () => {
    h.send.mockImplementation(async (c) =>
      isBackend(c)
        ? { MetricDataResults: [{ Id: "breq", Values: [20, 30] }, { Id: "b4xx", Values: [20] }, { Id: "b4xx", Values: [30] }] }
        : { MetricDataResults: [{ Id: "requests", Timestamps: [], Values: [900, 100] }, { Id: "errors", Timestamps: [], Values: [1] }] },
    );
    const d = await amplifyDay();
    expect(d).toMatchObject({ requests: 1000, errors5xx: 1, backendRequests: 50, backend4xx: 50 });
  });

  it("reads as zero when Amplify counted nothing, and is left off when the search is refused", async () => {
    h.send.mockImplementation(async (c) => (isBackend(c) ? { MetricDataResults: [] } : { MetricDataResults: [{ Id: "requests", Timestamps: [], Values: [10] }] }));
    expect(await amplifyDay()).toMatchObject({ backendRequests: 0, backend4xx: 0 });
    h.send.mockImplementation(async (c) => {
      if (isBackend(c)) throw Object.assign(new Error("not allowed"), { name: "AccessDenied" });
      return { MetricDataResults: [{ Id: "requests", Timestamps: [], Values: [10] }] };
    });
    // The other figures still show.
    expect(await amplifyDay()).toMatchObject({ requests: 10, backendRequests: null, backend4xx: null });
  });
});

describe("the site's own speed and errors", () => {
  it("reads the last 7 days in the same query as the 30 day figures the targets use", async () => {
    h.query.mockImplementation(async (text) =>
      /min\(created_at\)/.test(text)
        ? [{ since: "2026-12-23 12:00:00+00", total: 4519, errors: 25, fast: 4230, hour: 12, total7: 4519, errors7: 25, fast7: 4230, last_error: "2026-12-24", since_error: 800 }]
        : [],
    );
    const got = await health();
    expect(got).toMatchObject({ total30: 4519, errors30: 25, fast30: 4230, total7: 4519, errors7: 25, fast7: 4230, lastErrorOn: "2026-12-24", sinceLastError: 800, lastHour: 12 });
    const text = h.query.mock.calls.map(([t]) => t).find((t) => /min\(created_at\)/.test(t))!;
    // The window the targets are held against is not shortened.
    expect(text).toContain("created_at > now() - interval '30 days' and route <> '/api/app/vitals'");
    expect(text).toContain("interval '7 days'");
    expect(text).toContain("status >= 500");
  });

  it("is null, and the page says so, when the table cannot be read", async () => {
    h.query.mockImplementation(async () => { throw new Error("down"); });
    expect(await health()).toBeNull();
  });
});

describe("the other site's summary", () => {
  const SITE = "https://preview.example.test";
  const summary = (checksum: string) => ({ as_of: "2026-12-17", built_at: "2026-12-17 09:30:00+00", groups: 10, cancelled: 2, by_label: { "All good": 10 }, by_state: { GA: 10 }, checksum });
  const STAMP = "7:2026-12-17 09:30:00+00";
  const NOW = Date.parse("2026-12-25T18:00:00Z");
  const writes = () => h.query.mock.calls.filter(([text]) => /insert into public\.release_fact/.test(text));
  /** What the database holds for this site's last reading of the other one, and whether the other site answers. */
  function world(state: { stored?: { value: unknown; at: string }; answers?: unknown }) {
    h.query.mockImplementation(async (text) => {
      if (/from public\.release_fact where key/.test(text)) return state.stored ? [{ value: state.stored.value, computed_at: state.stored.at, release: STAMP }] : [];
      if (/left join public\.release_fact/.test(text)) return [{ stamp: STAMP, value: null, computed_at: null }];
      return [];
    });
    vi.stubGlobal("fetch", vi.fn(async () => (state.answers ? new Response(JSON.stringify(state.answers), { status: 200 }) : new Response("resting", { status: 503 }))));
  }

  it("is the fresh answer, stored for later, when the other site answers", async () => {
    world({ answers: summary("abc") });
    expect(await summaryOrLast(SITE, () => NOW)).toEqual({ summary: summary("abc"), readAt: null });
    expect(writes()).toHaveLength(1);
    expect(writes()[0][1]).toEqual(["other-site:preview.example.test", STAMP, JSON.stringify(summary("abc"))]);
  });

  it("is not stored again within the hour when nothing changed", async () => {
    world({ answers: summary("abc"), stored: { value: summary("abc"), at: "2026-12-25 17:30:00+00" } });
    await summaryOrLast(SITE, () => NOW);
    expect(writes()).toHaveLength(0);
  });

  it("is stored again when the other site holds a different build, or the stored copy is over an hour old", async () => {
    world({ answers: summary("new"), stored: { value: summary("abc"), at: "2026-12-25 17:30:00+00" } });
    await summaryOrLast(SITE, () => NOW);
    expect(writes()).toHaveLength(1);
    world({ answers: summary("abc"), stored: { value: summary("abc"), at: "2026-12-25 16:30:00+00" } });
    h.query.mockClear();
    await summaryOrLast(SITE, () => NOW);
    expect(writes()).toHaveLength(1);
  });

  it("is the last reading, with its time, when the other site does not answer", async () => {
    world({ stored: { value: summary("abc"), at: "2026-12-25 09:00:00+00" } });
    expect(await summaryOrLast(SITE, () => NOW)).toEqual({ summary: summary("abc"), readAt: "2026-12-25 09:00:00+00" });
    expect(writes()).toHaveLength(0);
  });

  it("is null when the other site does not answer and nothing usable was stored", async () => {
    world({});
    expect(await summaryOrLast(SITE, () => NOW)).toBeNull();
    world({ stored: { value: { groups: "ten" }, at: "2026-12-25 09:00:00+00" } });
    expect(await summaryOrLast(SITE, () => NOW)).toBeNull();
  });
});
