import { beforeEach, describe, expect, it, vi } from "vitest";

// A search asks the word index first and close spellings second. When Postgres stops the second at its time limit, the
// groups the first found are still the answer. The database is stood in for by one reply per query.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[]): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query }));

import { searchOrgs } from "@/lib/org";

const SLOW = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
const HIT = { ein: 1, display_name: "Maple Ridge Band Boosters Inc", name: "MAPLE RIDGE BAND BOOSTERS INC", city: "Decatur", state: "GA", status: "two", matched: "words", sim: 0.9 };
const isClose = (text: string) => text.includes("operator(extensions.%)");

beforeEach(() => { db.query.mockReset(); });

describe("a close-spelling search stopped at its time limit", () => {
  it("keeps the groups that hold every word typed", async () => {
    db.query.mockImplementation(async (text) => { if (isClose(text)) throw SLOW; return [HIT]; });
    expect((await searchOrgs("Maple Ridge Band Boosters", 10)).map((h) => h.ein)).toEqual([1]);
  });
  it("keeps the groups in the state typed after the name", async () => {
    db.query.mockImplementation(async (text, values) => { if (values?.[2] !== "GA") throw SLOW; return [HIT]; });
    expect((await searchOrgs("maple ridge band boosters georgia", 10)).map((h) => h.ein)).toEqual([1]);
  });
  it("passes the limit on when nothing was found yet, so the page can ask for another word", async () => {
    db.query.mockImplementation(async (text) => { if (isClose(text)) throw SLOW; return []; });
    await expect(searchOrgs("Maple Ridge Band Boosters", 10)).rejects.toMatchObject({ code: "57014" });
  });
  it("passes any other database error on", async () => {
    db.query.mockImplementation(async (text) => { if (isClose(text)) throw new Error("connection lost"); return [HIT]; });
    await expect(searchOrgs("Maple Ridge Band Boosters", 10)).rejects.toThrow("connection lost");
  });
});
