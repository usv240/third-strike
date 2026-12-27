import { beforeEach, describe, expect, it, vi } from "vitest";

// The code XX: groups whose IRS record gives no US state. public.state_load files them under "XX", while their own
// rows hold no state at all, so /api/v1/coverage and /api/v1/stats?state=XX have to count the same groups.
// The database is stood in for by a small table of answers, one per query the two endpoints make.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[]): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query, queryWith: db.query, isTimeout: () => false, pool: async () => ({}), shouldRetry: () => false, RETRY_WAITS_MS: [] }));

import { GET as coverageGET } from "@/app/api/v1/coverage/route";
import { GET as statsGET } from "@/app/api/v1/stats/route";
import { NO_STATE, NO_STATE_LABEL, stateLoad } from "@/lib/coverage";
import { SAMPLE_EIN } from "@/lib/format";
import { openapi } from "@/lib/openapi";

const LOAD = [
  { state: "CA", scope: "part", groups: 900, in_irs_file: 5000, as_of: "2026-12-08" },
  { state: "GA", scope: "full", groups: 4000, in_irs_file: 4000, as_of: "2026-12-08" },
  { state: "XX", scope: "part", groups: 143, in_irs_file: 310, as_of: "2026-12-08" },
];
// What the groups with no state on file count to, by status: 143 in all, as the load table says.
const NO_STATE_ROWS = [{ status: "two", n: "100" }, { status: "three_pending", n: "40" }, { status: "unclear", n: "3" }];
const GA_ROWS = [{ status: "clear", n: "3900" }, { status: "one", n: "100" }];

let counted: { text: string; values: unknown[] }[] = [];

beforeEach(() => {
  counted = [];
  db.query.mockReset();
  db.query.mockImplementation(async (text: string, values: unknown[] = []) => {
    if (/insert into public\.visitor_usage/.test(text)) return [{ count: 1 }];
    if (/from public\.state_load/.test(text)) return LOAD;
    if (/from public\.data_release/.test(text)) return [{ id: 7, as_of: "2026-12-08" }];
    if (/from public\.cancelled_group/.test(text)) return [{ total: 12, open: 5, since: "2023-12-11" }];
    if (/count\(\*\)/.test(text)) {
      counted.push({ text, values });
      // The stand-in follows the query's own third value: true reads the rows with no state.
      if (values[2] === true) return NO_STATE_ROWS;
      return values[1] === "GA" ? GA_ROWS : [];
    }
    return [];
  });
});

const call = (handler: (req: Request) => Promise<Response>, path: string) =>
  handler(new Request(`https://example.test${path}`, { headers: { authorization: "Bearer ts_demo_shared" } }));

describe("the code XX", () => {
  it("is found in the load table, like a state", async () => {
    expect(NO_STATE).toBe("XX");
    expect(await stateLoad("xx")).toEqual({ state: "XX", scope: "part", groups: 143, in_irs_file: 310 });
    expect((await stateLoad("GA"))?.scope).toBe("full");
    expect(await stateLoad("ZZ")).toBeNull();
  });

  it("is labelled in words by /api/v1/coverage, and only that row is", async () => {
    const res = await call(coverageGET, "/api/v1/coverage");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.states.map((s: { state: string }) => s.state)).toEqual(["CA", "GA", "XX"]);
    expect(body.states[2]).toEqual({ state: "XX", scope: "part", groups: 143, in_irs_file: 310, label: "No US state on file", as_of: "2026-12-08" });
    expect(body.states[0]).not.toHaveProperty("label");
    expect(body.states[1]).not.toHaveProperty("label");
    expect(body.total).toBe(5043);
    expect(NO_STATE_LABEL).toBe("No US state on file");
  });

  it("gets its counts from /api/v1/stats?state=XX, read from the rows with no state", async () => {
    const res = await call(statsGET, "/api/v1/stats?state=xx");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe("XX");
    expect(body.label).toBe("No US state on file");
    expect(body.scope).toBe("part");
    expect(body.in_irs_file).toBe(310);
    // The same 143 groups coverage lists for the code.
    expect(body.total).toBe(143);
    expect(body.counts_by_status).toEqual({ two: 100, three_pending: 40, unclear: 3 });
    expect(body.counts_by_visible_status).toEqual({ two_years_missing: 100, last_day_passed: 40, check_irs_record: 3 });

    expect(counted).toHaveLength(1);
    expect(counted[0].values).toEqual([SAMPLE_EIN, "XX", true]);
    // Every value travels as a parameter, and the null test sits behind the third one.
    expect(counted[0].text).toMatch(/g\.state = \$2 or \(\$3::boolean and g\.state is null\)/);
    expect(counted[0].text).not.toContain("XX");
  });

  it("leaves a state's counts as they were", async () => {
    const res = await call(statsGET, "/api/v1/stats?state=GA");
    const body = await res.json();
    expect(body.state).toBe("GA");
    expect(body).not.toHaveProperty("label");
    expect(body.total).toBe(4000);
    expect(body.scope).toBe("full");
    expect(counted[0].values).toEqual([SAMPLE_EIN, "GA", false]);
  });

  it("still answers 404 for a code that is not loaded, and says where the loaded codes are listed", async () => {
    const res = await call(statsGET, "/api/v1/stats?state=ZZ");
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
    expect(body.error.next).toContain("/api/v1/coverage");
    expect(counted).toHaveLength(0);
  });

  it("is described in the OpenAPI document on both endpoints", () => {
    const doc = JSON.stringify(openapi("https://example.test").paths);
    const paths = openapi("https://example.test").paths;
    expect(JSON.stringify(paths["/api/v1/stats"].get.parameters)).toContain("XX");
    expect(JSON.stringify(paths["/api/v1/coverage"])).toContain("No US state on file");
    expect(doc).toContain("label");
  });
});
