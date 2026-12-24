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
  let spec: {
    paths: Record<string, Record<string, unknown>>;
    components: { schemas: { Org: { required: string[]; properties: { visible_status: { enum: string[] } } } } };
  };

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

  it("sends the security headers on pages and on the API, and keeps a group with missing years out of search engines", async () => {
    for (const p of ["/", "/org/sample", "/status", "/api/v1/openapi.json"]) {
      const r = await fetch(`${BASE}${p}`, { headers: UA });
      const h = (k: string) => r.headers.get(k) ?? "";
      expect(h("strict-transport-security"), p).toMatch(/max-age=\d{7,}/);
      expect(h("x-content-type-options"), p).toBe("nosniff");
      expect(h("x-frame-options"), p).toBe("DENY");
      expect(h("referrer-policy"), p).toBe("strict-origin-when-cross-origin");
      const csp = h("content-security-policy");
      for (const rule of ["default-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "form-action 'self'", "object-src 'none'"]) expect(csp, `${p}: ${rule}`).toContain(rule);
    }
    // A real group with a form missing stays out of search engines; the made-up sample is open to them.
    const real = await (await fetch(`${BASE}/org/581971535`, { headers: UA })).text();
    expect(real).toMatch(/<meta name="robots" content="noindex, follow"\/?>/);
    const sample = await (await fetch(`${BASE}/org/sample`, { headers: UA })).text();
    expect(sample).not.toMatch(/<meta name="robots" content="noindex/);
  });

  it("turns away an IRS watch report the site's key did not sign", async () => {
    const report = JSON.stringify({ checked_at: "2026-01-01T00:00:00Z", files: [] });
    const r = await fetch(`${BASE}/api/app/irs-watch`, {
      method: "POST",
      headers: { ...UA, "content-type": "application/json" },
      body: JSON.stringify({ report, signature: Buffer.from("not a signature").toString("base64") }),
    });
    expect(r.status).toBe(401);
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

  // The body of an error, checked for the one shape: JSON, a code, a message and a request id.
  async function errorOf(r: Response, what: string) {
    expect(r.headers.get("content-type"), what).toMatch(/^application\/json/);
    const d = await r.json();
    expect(typeof d.error.message, what).toBe("string");
    expect(d.error.request_id, what).toMatch(/^req_/);
    return d.error as { code: string; message: string; next?: string };
  }

  it("answers an unknown path under /api/v1 with a JSON 404, on every method and without a key", async () => {
    for (const [method, path] of [["GET", "/api/v1/nope"], ["GET", "/api/v1/orgs/sample/nope"], ["GET", "/api/v1/orgs"], ["GET", "/api/v1"], ["POST", "/api/v1/nope"], ["DELETE", "/api/v1/nope"]]) {
      const r = await fetch(`${BASE}${path}`, { method, headers: UA });
      expect(r.status, `${method} ${path}`).toBe(404);
      const e = await errorOf(r, `${method} ${path}`);
      expect(e.code, `${method} ${path}`).toBe("not_found");
      expect(e.next, `${method} ${path}`).toContain("/api/v1/openapi.json");
    }
  });

  it("answers a wrong method with a JSON 405 and an Allow header, on every endpoint in the document", async () => {
    const all = ["get", "post", "put", "patch", "delete"];
    for (const [path, item] of Object.entries(spec.paths)) {
      const serves = all.filter((m) => m in item);
      const url = `${BASE}${path.replace("{ein}", "sample")}`;
      for (const method of all.filter((m) => !serves.includes(m))) {
        const what = `${method.toUpperCase()} ${path}`;
        const r = await fetch(url, { method: method.toUpperCase(), headers: UA });
        expect(r.status, what).toBe(405);
        expect((await errorOf(r, what)).code, what).toBe("method_not_allowed");
        const allow = (r.headers.get("allow") ?? "").split(", ");
        expect(allow, what).toEqual(expect.arrayContaining([...serves.map((m) => m.toUpperCase()), "OPTIONS"]));
        expect(allow, what).not.toContain(method.toUpperCase());
      }
      // The document itself says so: each operation lists the 405.
      for (const m of serves) expect((item[m] as { responses: Record<string, unknown> }).responses, `${m} ${path}`).toHaveProperty("405");
    }
    const batch = await fetch(`${BASE}/api/v1/batch`, { headers: UA });
    expect(batch.status).toBe(405);
    expect(batch.headers.get("allow")).toBe("POST, OPTIONS");
    expect((await fetch(`${BASE}/api/v1/stats`, { method: "POST", headers: UA })).headers.get("allow")).toBe("GET, HEAD, OPTIONS");
    expect((await fetch(`${BASE}/api/v1/openapi.json`, { method: "POST", headers: UA })).status).toBe(405);
  });

  it("names the bearer scheme in WWW-Authenticate on a 401", async () => {
    const none = await fetch(`${BASE}/api/v1/orgs/sample`, { headers: UA });
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toBe('Bearer realm="Third Strike API"');
    expect((await errorOf(none, "no key")).code).toBe("unauthorized");
    for (const bad of ["nope", "ts_live_00000000_0000000000000000"]) {
      const r = await get("/api/v1/orgs/sample", bad);
      expect(r.status, bad).toBe(401);
      expect(r.headers.get("www-authenticate"), bad).toBe('Bearer realm="Third Strike API", error="invalid_token"');
    }
    const mcp = await fetch(`${BASE}/api/mcp`, { method: "POST", headers: { ...UA, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
    expect(mcp.status).toBe(401);
    expect(mcp.headers.get("www-authenticate")).toMatch(/^Bearer realm=/);
  });

  it("counts the groups with no US state on file under the code XX, the same in coverage and in stats", async () => {
    const c: { states: { state: string; label?: string; groups: number }[] } = await (await get("/api/v1/coverage")).json();
    const xx = c.states.find((s) => s.state === "XX");
    // Only the code XX carries a label: every other row is a state or territory by its own code.
    expect(c.states.filter((s) => s.label).map((s) => s.state)).toEqual(xx ? ["XX"] : []);
    const r = await get("/api/v1/stats?state=XX");
    if (!xx) {
      // A load with a state on every record lists no XX.
      expect(r.status).toBe(404);
      return;
    }
    expect(xx.label).toBe("No US state on file");
    expect(r.status).toBe(200);
    const s: { state: string; label: string; total: number; scope: string; counts_by_visible_status: Record<string, number> } = await r.json();
    expect(s.state).toBe("XX");
    expect(s.label).toBe("No US state on file");
    expect(s.scope).toBe("part");
    expect(s.total).toBe(xx.groups);
    expect(Object.values(s.counts_by_visible_status).reduce((n, v) => n + v, 0)).toBe(s.total);
    // A state keeps its own answer, without the label.
    const ga = await (await get("/api/v1/stats?state=GA")).json();
    expect(ga.label).toBeUndefined();
    expect(ga.total).toBeGreaterThan(0);
    // A code that is not loaded still answers 404, and says where the loaded codes are listed.
    const zz = await get("/api/v1/stats?state=ZZ");
    expect(zz.status).toBe(404);
    expect((await errorOf(zz, "ZZ")).next).toContain("/api/v1/coverage");
  });

  it("counts the statuses on /developers from the document's own list", async () => {
    const codes = spec.components.schemas.Org.properties.visible_status.enum;
    expect(codes.length).toBeGreaterThan(0);
    const html = await (await fetch(`${BASE}/developers`, { headers: UA })).text();
    const said = /one of the (?:<!-- -->)?(\d+)(?:<!-- -->)? statuses the site uses/.exec(html);
    expect(said?.[1]).toBe(String(codes.length));
  });
});

describe.skipIf(!BASE)("site files", () => {
  it("serves a favicon and a web app manifest whose icons all load", async () => {
    const ico = await fetch(`${BASE}/favicon.ico`, { headers: UA });
    expect(ico.status).toBe(200);
    expect(ico.headers.get("content-type")).toMatch(/^image\//);
    // An .ico file opens with 00 00 01 00.
    expect([...new Uint8Array(await ico.arrayBuffer()).slice(0, 4)]).toEqual([0, 0, 1, 0]);

    const r = await fetch(`${BASE}/manifest.webmanifest`, { headers: UA });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/manifest\+json|application\/json/);
    const m: { name: string; short_name: string; start_url: string; display: string; theme_color: string; background_color: string; icons: { src: string; type: string }[] } = await r.json();
    expect(m.name).toBe("Third Strike");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(m.icons.length).toBeGreaterThan(0);
    for (const icon of m.icons) {
      const i = await fetch(`${BASE}${icon.src}`, { headers: UA });
      expect(i.status, icon.src).toBe(200);
      expect(i.headers.get("content-type"), icon.src).toContain(icon.type === "image/x-icon" ? "image/" : icon.type);
    }
    // Next.js links the manifest from every page on its own.
    expect(await (await fetch(`${BASE}/`, { headers: UA })).text()).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"/);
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

  it("carries the rate-limit headers a REST reply does", async () => {
    const post = (body: object) =>
      fetch(`${BASE}/api/mcp`, { method: "POST", headers: { ...UA, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    const rest = await get("/api/v1/rules");
    // A tool call is counted against the key, so it carries all three headers, one call further on than the REST reply.
    const call = await post({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "explain_rule", arguments: { topic: "due_dates" } } });
    expect(call.status).toBe(200);
    expect(call.headers.get("x-ratelimit-limit")).toBe(rest.headers.get("x-ratelimit-limit"));
    expect(call.headers.get("x-ratelimit-reset")).toMatch(/^\d+$/);
    expect(Number(call.headers.get("x-ratelimit-remaining"))).toBe(Math.max(0, Number(rest.headers.get("x-ratelimit-remaining")) - 1));
    // The handshake is free: it carries the limit and the reset time, and no remaining count.
    const list = await post({ jsonrpc: "2.0", id: 8, method: "tools/list" });
    expect(list.headers.get("x-ratelimit-limit")).toBe(rest.headers.get("x-ratelimit-limit"));
    expect(list.headers.get("x-ratelimit-reset")).toMatch(/^\d+$/);
    expect(list.headers.get("x-ratelimit-remaining")).toBeNull();
    // GET names the method the server takes.
    const wrong = await fetch(`${BASE}/api/mcp`, { headers: UA });
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get("allow")).toBe("POST, OPTIONS");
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
