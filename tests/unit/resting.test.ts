import { beforeEach, describe, expect, it, vi } from "vitest";

// What a visitor gets when the database is busy. A search that Postgres stopped at its time limit is the visitor's cue
// to add a word, and is a plain answer. Anything else is "resting": a 503 that says when to try again and is never
// kept by the edge cache or a browser. On December 23, 2026 six searches were answered 503 and nothing in the log
// said why; the cause is logged now.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[], _options?: unknown): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query, queryWith: db.query, isTimeout: (e: unknown) => (e as { code?: string })?.code === "57014" }));

import { GET as searchGET } from "@/app/api/app/search/route";
import { POST as matchPOST } from "@/app/api/app/match/route";
import { GET as summaryGET } from "@/app/api/app/release-summary/route";
import { RESTING_HEADERS, RETRY_AFTER_SECONDS } from "@/lib/resting";

const SLOW = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
const FULL = Object.assign(new Error('too many connections for database "amplify"'), { code: "53300" });
// The site's own load test names itself; requests with this name are not written to the metrics table.
const QUIET = { "user-agent": "third-strike-load-test" };
const isClose = (text: string) => text.includes("operator(extensions.%)");

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  db.query.mockReset();
  db.query.mockImplementation(async () => []);
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

function resting(res: Response) {
  expect(res.status).toBe(503);
  expect(res.headers.get("retry-after")).toBe(String(RETRY_AFTER_SECONDS));
  expect(res.headers.get("cache-control")).toBe("no-store");
}

describe("the resting answer", () => {
  it("says when to try again, in whole seconds, and is never cached", () => {
    expect(RESTING_HEADERS).toEqual({ "retry-after": "2", "cache-control": "no-store" });
  });
});

describe("search", () => {
  const ask = (q: string) => searchGET(new Request(`https://example.test/api/app/search?q=${encodeURIComponent(q)}`, { headers: QUIET }));

  it("asks for another word when the search was stopped at its time limit", async () => {
    db.query.mockImplementation(async (text) => { if (isClose(text)) throw SLOW; return []; });
    const res = await ask("high school boosters");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toEqual([]);
    expect(body.error).toBe("That search covers too many groups. Add a word, such as the school or the city.");
    expect(log).not.toHaveBeenCalled();
  });

  it("rests, and logs the cause with its Postgres code, when the database is full", async () => {
    db.query.mockImplementation(async () => { throw FULL; });
    const res = await ask("maple ridge band boosters");
    resting(res);
    expect((await res.json()).error).toBe("Search is resting for a moment. Please try again.");
    expect(log).toHaveBeenCalledWith("search", "53300", FULL.message);
  });

  it("answers from the word index alone when it can", async () => {
    db.query.mockImplementation(async (text) => {
      if (isClose(text)) throw SLOW;
      return [{ ein: 1, display_name: "Maple Ridge Band Boosters Inc", name: "MAPLE RIDGE BAND BOOSTERS INC", city: "Decatur", state: "GA", status: "two", matched: "words", sim: 0.9 }];
    });
    const res = await ask("maple ridge band boosters");
    expect(res.status).toBe(200);
    expect((await res.json()).results).toHaveLength(1);
    expect(res.headers.get("cache-control")).toContain("s-maxage=600");
  });
});

describe("the list checker", () => {
  it("rests with a time to try again when matching cannot reach the database", async () => {
    db.query.mockImplementation(async () => { throw FULL; });
    const res = await matchPOST(new Request("https://example.test/api/app/match", { method: "POST", headers: { ...QUIET, "content-type": "application/json" }, body: JSON.stringify({ items: [{ name: "Maple Ridge Band Boosters" }] }) }));
    resting(res);
    expect(log).toHaveBeenCalledWith("match", "53300", FULL.message);
  });

  it("counts a row looked up by name with one query, not two", async () => {
    db.query.mockImplementation(async (text) => (/insert into public\.visitor_usage/.test(text) ? [{ count: 1 }] : []));
    const res = await matchPOST(new Request("https://example.test/api/app/match", { method: "POST", headers: { ...QUIET, "content-type": "application/json" }, body: JSON.stringify({ items: [{ name: "Maple Ridge Band Boosters" }] }) }));
    expect(res.status).toBe(200);
    expect(db.query.mock.calls.filter(([text]) => /public\.visitor_usage/.test(text))).toHaveLength(1);
  });
});

describe("the release summary", () => {
  it("rests with a time to try again while the first reading is still being worked out", async () => {
    db.query.mockImplementation(async () => { throw new Error("timeout exceeded when trying to connect"); });
    resting(await summaryGET(new Request("https://example.test/api/app/release-summary", { headers: QUIET })));
  });
});
