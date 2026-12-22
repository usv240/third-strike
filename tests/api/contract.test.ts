// Contract test for the public API and MCP server, against a running site.
// Run: API_BASE=https://third-strike.amplify.app npx vitest run tests/api
import { beforeAll, describe, expect, it } from "vitest";

const BASE = process.env.API_BASE?.replace(/\/$/, "");
const UA = { "user-agent": "third-strike-contract-test/1.0" };
let key = "ts_demo_shared";

async function get(path: string, k = key) {
  return fetch(`${BASE}${path}`, { headers: { ...UA, authorization: `Bearer ${k}` } });
}

describe.skipIf(!BASE)("public API", () => {
  let spec: { paths: Record<string, unknown>; components: { schemas: { Org: { required: string[] } } } };

  beforeAll(async () => {
    spec = await (await fetch(`${BASE}/api/v1/openapi.json`, { headers: UA })).json();
    const r = await fetch(`${BASE}/api/app/keys/starter`, { method: "POST", headers: { ...UA, origin: BASE! } });
    const d = await r.json();
    key = d.key ?? d.demo;
  });

  it("publishes an OpenAPI 3.1 document listing every endpoint", () => {
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining(["/api/v1/orgs/{ein}", "/api/v1/orgs/{ein}/timeline", "/api/v1/search", "/api/v1/batch", "/api/v1/stats", "/api/v1/coverage", "/api/v1/releases/latest", "/api/v1/rules"]),
    );
  });

  it("lists every loaded state, and the counts add up to the total", async () => {
    const r = await get("/api/v1/coverage");
    expect(r.status).toBe(200);
    const c: { total: number; part_groups: number; part_as_of: string; states: { state: string; scope: string; groups: number; as_of: string }[] } = await r.json();
    expect(c.states.reduce((n, s) => n + s.groups, 0)).toBe(c.total);
    expect(c.states.filter((s) => s.scope === "part").reduce((n, s) => n + s.groups, 0)).toBe(c.part_groups);
    expect(c.states.find((s) => s.state === "GA")?.scope).toBe("full");
    expect(c.part_as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns the sample group with every required field, private and with limits", async () => {
    const r = await get("/api/v1/orgs/sample");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(Number(r.headers.get("x-ratelimit-remaining"))).toBeGreaterThanOrEqual(0);
    expect(r.headers.get("x-data-release")).toMatch(/^\d{6}$/);
    const org = await r.json();
    for (const f of spec.components.schemas.Org.required) expect(org).toHaveProperty(f);
    expect(org.visible_status).toBe("two_years_missing");
    expect(org.check_first_step).toBeNull();
    const longForm = await (await get("/api/v1/orgs/581971535")).json();
    expect(longForm.verdict).toBe("check_first");
    expect(longForm.check_first_step).toMatch(/Form 8868.*then file\.$/);
    expect(org.filing.file_by).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns the timeline, search, stats, release and rules", async () => {
    for (const p of ["/api/v1/orgs/sample/timeline", "/api/v1/search?q=little%20league&limit=2", "/api/v1/stats", "/api/v1/releases/latest", "/api/v1/rules"]) {
      const r = await get(p);
      expect(r.status, p).toBe(200);
      expect(r.headers.get("cache-control"), p).toBe("private, no-store");
    }
  });

  it("matches a list by EIN and by name", async () => {
    const r = await fetch(`${BASE}/api/v1/batch`, {
      method: "POST",
      headers: { ...UA, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ items: [{ ein: "sample" }, { name: "zzzz qqqq xxxx" }] }),
    });
    const d = await r.json();
    expect(d.results[0].confidence).toBe("exact");
    expect(d.results[1].match).toBeNull();
  });

  it("answers errors in one shape", async () => {
    const cases: [string, string | undefined, number, string][] = [
      ["/api/v1/orgs/sample", "nope", 401, "unauthorized"],
      ["/api/v1/orgs/12", undefined, 400, "bad_request"],
      ["/api/v1/orgs/000000001", undefined, 404, "not_found"],
      ["/api/v1/search?q=a", undefined, 400, "bad_request"],
    ];
    for (const [p, k, status, code] of cases) {
      const r = await get(p, k ?? key);
      expect(r.status, p).toBe(status);
      const d = await r.json();
      expect(d.error.code, p).toBe(code);
      expect(d.error.request_id, p).toMatch(/^req_/);
    }
  });
});

describe.skipIf(!BASE)("MCP server", () => {
  const rpc = async (body: object) =>
    (await fetch(`${BASE}/api/mcp`, { method: "POST", headers: { ...UA, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) })).json();

  it("initialises and lists three tools", async () => {
    const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    expect(init.result.serverInfo.name).toBe("third-strike");
    const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(["check_group", "search_groups", "explain_rule"]);
  });

  it("answers each tool", async () => {
    const check = await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "check_group", arguments: { ein: "sample" } } });
    expect(check.result.content[0].text).toContain("2 years missing");
    const longForm = await rpc({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "check_group", arguments: { ein: "581971535" } } });
    expect(longForm.result.content[0].text).toMatch(/The check: .*Form 8868/);
    expect(longForm.result.content[0].text).not.toContain("not a phone or tablet");
    const search = await rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "search_groups", arguments: { query: "little league", limit: 2 } } });
    expect(search.result.structuredContent.results.length).toBeGreaterThan(0);
    const rule = await rpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "explain_rule", arguments: { topic: "due_dates" } } });
    expect(rule.result.content[0].text).toContain("May 15");
  });
});

// Last in the file, so the key the tests above share stays on.
describe.skipIf(!BASE)("key revoke", () => {
  it("revokes a starter key with the key itself, and keeps the shared demo key on", async () => {
    const del = (k: string) => fetch(`${BASE}/api/v1/keys/self`, { method: "DELETE", headers: { ...UA, authorization: `Bearer ${k}` } });
    expect((await del("ts_demo_shared")).status).toBe(400);
    const d = await (await fetch(`${BASE}/api/app/keys/starter`, { method: "POST", headers: { ...UA, origin: BASE! } })).json();
    if (!d.key) return; // three new keys a visitor a day: the demo key came back instead
    const r = await del(d.key);
    expect(r.status).toBe(200);
    expect((await r.json()).revoked).toBe(true);
    expect((await get("/api/v1/orgs/sample", d.key)).status).toBe(401);
  });
});
