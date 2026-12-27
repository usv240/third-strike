import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// On December 23 and 24, 2026 the district lookup stopped at its 2.5 second limit 17 times (CloudWatch: "canceling
// statement due to statement timeout"). It read every group in the ZIP codes and put each name through a regular
// expression. The fix is two indexes that hold only the school groups. Postgres uses such an index only when the
// query carries the very same test as text, so these tests hold the query, the library and the migration together.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[]): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query, queryWith: db.query, isTimeout: (e: unknown) => (e as { code?: string })?.code === "57014" }));

import { GET } from "@/app/api/app/district/route";
import { districtGroups } from "@/lib/district";
import { CANCELLED_SCHOOL, ORG_SCHOOL, SCHOOL_INDEXES, SCHOOL_NAME } from "@/lib/district-sql";
import { SAMPLE_EIN } from "@/lib/format";
import { RETRY_AFTER_SECONDS } from "@/lib/resting";
import { SCHOOL_LIKE } from "@/lib/other-names";

const MIGRATION = readFileSync("migrations/20261225101500_school_groups_by_zip_index.sql", "utf8");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const SLOW = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });

beforeEach(() => { db.query.mockReset(); db.query.mockImplementation(async () => []); });

describe("the school group indexes", () => {
  it("are in the migration exactly as the library writes them", () => {
    expect(SCHOOL_INDEXES).toHaveLength(2);
    for (const statement of SCHOOL_INDEXES) expect(oneLine(MIGRATION)).toContain(oneLine(statement));
  });

  it("carry the test the queries carry", () => {
    expect(SCHOOL_INDEXES[0]).toContain(`where ${ORG_SCHOOL};`);
    expect(SCHOOL_INDEXES[1]).toContain(`where ${CANCELLED_SCHOOL};`);
    // The cancelled list has no NTEE code, so its test is the name test alone.
    expect(ORG_SCHOOL).toContain("ntee like 'B94%'");
    expect(CANCELLED_SCHOOL).not.toContain("ntee");
  });

  it("use the same words as the name test the rest of the site uses", () => {
    // Postgres writes a word edge as \m and \M where JavaScript writes \b; the words between are the same.
    const asJs = SCHOOL_NAME.replace(/\\[mM]/g, "\\b");
    expect(asJs).toBe(SCHOOL_LIKE.source);
  });

  it("hold no quote, so the test can sit inside the query as text", () => {
    expect(SCHOOL_NAME).not.toContain("'");
  });
});

describe("the district queries", () => {
  it("send the school test as part of the query and the ZIP codes as the only values", async () => {
    await districtGroups(["30030", "30033"]);
    const calls = db.query.mock.calls;
    expect(calls).toHaveLength(4);
    const org = calls.filter(([text]) => /from public\.org/.test(text));
    const gone = calls.filter(([text]) => /from public\.cancelled_group/.test(text));
    expect(org).toHaveLength(2);
    expect(gone).toHaveLength(2);
    for (const [text, values] of org) {
      expect(text).toContain(ORG_SCHOOL);
      expect(text).toContain("zip5 = any($1::bpchar[])");
      expect(values).toEqual([["30030", "30033"], SAMPLE_EIN]);
    }
    for (const [text, values] of gone) {
      expect(text).toContain(CANCELLED_SCHOOL);
      expect(values).toEqual([["30030", "30033"]]);
    }
  });
});

describe("a district lookup the database stopped", () => {
  const ask = () => GET(new Request("https://example.test/api/app/district?zips=30030,30033", { headers: { "user-agent": "third-strike-load-test" } }));

  it("answers 503 with a time to try again, and is never kept by a cache", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.query.mockImplementation(async () => { throw SLOW; });
    const res = await ask();
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe(String(RETRY_AFTER_SECONDS));
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).error).toBe("The district list is resting for a moment. Please try again.");
    // The cause is in the log with its Postgres code, so the next reading of CloudWatch says why.
    expect(log).toHaveBeenCalledWith("district", "57014", SLOW.message);
    log.mockRestore();
  });

  it("answers with the groups once the database does", async () => {
    db.query.mockImplementation(async (text) => {
      if (/count\(\*\)/.test(text)) return /cancelled_group/.test(text) ? [] : [{ zip: "30030", n: 1 }];
      if (/from public\.org/.test(text)) return [{ name: "Oak Grove PTA", legal: "OAK GROVE PTA", city: "Decatur", zip: "30030", ein: "001234567", ntee: "B94", state: "GA" }];
      return [];
    });
    const res = await ask();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.empty).toEqual(["30033"]);
    expect(body.groups[0].ein).toBe("001234567");
  });
});
