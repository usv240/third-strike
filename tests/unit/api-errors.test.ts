import { beforeEach, describe, expect, it, vi } from "vitest";

// The API's one error shape on the statuses a client meets before it reaches an endpoint: 401, 404 and 405.
// The database is stood in for, so these run with no server: each test says which rows it answers with.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[]): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query, queryWith: db.query, isTimeout: () => false, pool: async () => ({}), shouldRetry: () => false, RETRY_WAITS_MS: [] }));

import { apiError, apiJson, apiNotFound, authenticate, methodNotAllowed, rateLimitHeaders, WWW_AUTHENTICATE, type ApiCaller } from "@/lib/api";
import { openapi } from "@/lib/openapi";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (req: Request, ctx?: unknown) => Response | Promise<Response>;
type RouteModule = Partial<Record<(typeof METHODS)[number] | "OPTIONS", Handler>>;

// Every route file under /api/v1, by the path it serves: "/api/v1/orgs/[ein]", "/api/v1/[[...missing]]" and so on.
const files = import.meta.glob<RouteModule>("../../app/api/v1/**/route.ts");
const routes = Object.fromEntries(Object.entries(files).map(([file, load]) => [file.replace(/^.*\/app(\/api\/v1.*)\/route\.ts$/, "$1"), load]));

async function errorOf(res: Response) {
  expect(res.headers.get("content-type")).toMatch(/^application\/json/);
  const body = await res.json();
  expect(Object.keys(body)).toEqual(["error"]);
  expect(typeof body.error.message).toBe("string");
  expect(body.error.request_id).toMatch(/^req_[0-9a-f]{8}$/);
  expect(res.headers.get("x-request-id")).toBe(body.error.request_id);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  return body.error as { code: string; message: string; next?: string };
}

beforeEach(() => {
  db.query.mockReset();
  db.query.mockImplementation(async () => []);
});

describe("401", () => {
  it("names the bearer scheme in WWW-Authenticate, and only on a 401", async () => {
    const res = apiError(401, "unauthorized", "Send a key.");
    expect(res.headers.get("www-authenticate")).toBe('Bearer realm="Third Strike API"');
    expect(WWW_AUTHENTICATE).toBe('Bearer realm="Third Strike API"');
    expect((await errorOf(res)).code).toBe("unauthorized");
    for (const status of [400, 404, 405, 429, 503]) expect(apiError(status, "bad_request", "x").headers.get("www-authenticate"), String(status)).toBeNull();
  });

  it("lets a browser read the header across origins", () => {
    const exposed = apiError(401, "unauthorized", "x").headers.get("access-control-expose-headers") ?? "";
    for (const name of ["www-authenticate", "allow", "retry-after", "x-ratelimit-remaining"]) expect(exposed.split(", ")).toContain(name);
  });

  it("answers a request with no key, and tells a key that is not good from a missing one", async () => {
    const at = "https://example.test/api/v1/orgs/sample";
    const none = await authenticate(new Request(at));
    expect(none).toBeInstanceOf(Response);
    expect((none as Response).status).toBe(401);
    expect((none as Response).headers.get("www-authenticate")).toBe('Bearer realm="Third Strike API"');
    expect(db.query).not.toHaveBeenCalled();

    // A key in the wrong shape never reaches the database; a well-formed key the table does not hold does.
    for (const key of ["nope", "ts_live_00000000_0000000000000000"]) {
      const bad = (await authenticate(new Request(at, { headers: { authorization: `Bearer ${key}` } }))) as Response;
      expect(bad.status, key).toBe(401);
      expect(bad.headers.get("www-authenticate"), key).toBe('Bearer realm="Third Strike API", error="invalid_token"');
      expect((await errorOf(bad)).code, key).toBe("unauthorized");
    }
    expect(db.query).toHaveBeenCalledTimes(1);
  });
});

describe("404 and 405", () => {
  it("builds the 404 for a path no endpoint serves", async () => {
    const res = apiNotFound();
    expect(res.status).toBe(404);
    const e = await errorOf(res);
    expect(e.code).toBe("not_found");
    expect(e.next).toContain("/api/v1/openapi.json");
  });

  it("builds the 405 with an Allow header that lists what the endpoint takes", async () => {
    const get = methodNotAllowed("GET")();
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toBe("GET, HEAD, OPTIONS");
    const e = await errorOf(get);
    expect(e.code).toBe("method_not_allowed");
    expect(e.message).toBe("This endpoint takes GET.");
    expect(methodNotAllowed("POST")().headers.get("allow")).toBe("POST, OPTIONS");
    expect(methodNotAllowed("DELETE")().headers.get("allow")).toBe("DELETE, OPTIONS");
  });

  it("answers every method on a path under /api/v1 that no endpoint serves", async () => {
    const missing = await routes["/api/v1/[[...missing]]"]();
    for (const m of METHODS) {
      const res = await missing[m]!(new Request("https://example.test/api/v1/nope", { method: m }));
      expect(res.status, m).toBe(404);
      expect((await errorOf(res)).code, m).toBe("not_found");
    }
    expect((await missing.OPTIONS!(new Request("https://example.test/api/v1/nope", { method: "OPTIONS" }))).status).toBe(204);
  });

  it("answers a wrong method with a 405 on every endpoint the OpenAPI document lists", async () => {
    const paths = openapi("https://example.test").paths as Record<string, Record<string, { responses: Record<string, unknown> }>>;
    // Every route file is in the document, and every path in the document has its route file. The two that stand
    // outside it are the document itself and the catch-all for unknown paths.
    const outside = ["/api/v1/[[...missing]]", "/api/v1/openapi.json"];
    expect(Object.keys(routes).filter((r) => !outside.includes(r)).sort()).toEqual(Object.keys(paths).map((p) => p.replace("{ein}", "[ein]")).sort());
    const doc = await routes["/api/v1/openapi.json"]();
    for (const m of METHODS.filter((x) => x !== "GET")) {
      const res = await doc[m]!(new Request("https://example.test/api/v1/openapi.json", { method: m }));
      expect(res.status, `${m} openapi.json`).toBe(405);
      expect(res.headers.get("allow"), `${m} openapi.json`).toBe("GET, HEAD, OPTIONS");
    }

    for (const [path, item] of Object.entries(paths)) {
      const mod = await routes[path.replace("{ein}", "[ein]")]();
      const serves = METHODS.filter((m) => m.toLowerCase() in item);
      expect(serves.length, path).toBeGreaterThan(0);
      for (const m of METHODS) expect(typeof mod[m], `${m} ${path}`).toBe("function");
      for (const m of METHODS.filter((x) => !serves.includes(x))) {
        const res = await mod[m]!(new Request(`https://example.test${path.replace("{ein}", "sample")}`, { method: m }));
        expect(res.status, `${m} ${path}`).toBe(405);
        expect((await errorOf(res)).code, `${m} ${path}`).toBe("method_not_allowed");
        expect(res.headers.get("allow"), `${m} ${path}`).toBe([...serves.flatMap((s) => (s === "GET" ? ["GET", "HEAD"] : [s])), "OPTIONS"].join(", "));
      }
      // The document says the same: each operation lists the 405, and each keyed one the 401 with its header.
      for (const m of serves) {
        const responses = item[m.toLowerCase()].responses;
        expect(responses[405], `${m} ${path}`).toEqual({ $ref: "#/components/responses/MethodNotAllowed" });
        if (path !== "/api/v1/signing-key") expect(responses[401], `${m} ${path}`).toEqual({ $ref: "#/components/responses/Unauthorized" });
      }
    }
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe("rate-limit headers", () => {
  const caller: ApiCaller = { kind: "starter", id: "k", limit: 200, remaining: 150, reset: 1798156800 };

  it("are the same three on REST and on a counted MCP call", () => {
    expect(rateLimitHeaders(caller)).toEqual({ "x-ratelimit-limit": "200", "x-ratelimit-remaining": "150", "x-ratelimit-reset": "1798156800" });
    const res = apiJson({ ok: true }, caller);
    for (const [name, value] of Object.entries(rateLimitHeaders(caller))) expect(res.headers.get(name), name).toBe(value);
    expect(rateLimitHeaders({ ...caller, remaining: -1 })["x-ratelimit-remaining"]).toBe("0");
  });

  it("leave out the remaining count on a call that was not counted", () => {
    expect(rateLimitHeaders(caller, false)).toEqual({ "x-ratelimit-limit": "200", "x-ratelimit-reset": "1798156800" });
  });
});
