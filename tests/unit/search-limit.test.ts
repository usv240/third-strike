import { beforeEach, describe, expect, it, vi } from "vitest";

// A search asks the word index first and close spellings second. When Postgres stops the second at its time limit, the
// groups the first found are still the answer. The database is stood in for by one reply per query.
type Options = { ms: number; similarity?: number };
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[], _options?: { ms: number; similarity?: number }): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({
  query: db.query,
  queryLong: db.query,
  queryWith: db.query,
  isTimeout: (e: unknown) => (e as { code?: string })?.code === "57014",
}));

import { CLEAR_WORD_HIT, searchOrgs } from "@/lib/org";
import { CLOSE_FIRST, CLOSE_THEN } from "@/lib/match-confidence";

const SLOW = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
// Holds every word typed, but reads differently enough that close spellings are still worth a look.
const HIT = { ein: 1, display_name: "Maple Ridge Band Boosters Inc", name: "MAPLE RIDGE BAND BOOSTERS INC", city: "Decatur", state: "GA", status: "two", matched: "words", sim: 0.4 };
const CLEAR = { ...HIT, ein: 2, sim: 0.9 };
const NEAR = { ...HIT, ein: 3, matched: "close", sim: 0.5 };
const isClose = (text: string) => text.includes("operator(extensions.%)");
const closeCalls = () => db.query.mock.calls.filter(([text]) => isClose(text)).map(([, , options]) => options as Options);

beforeEach(() => { db.query.mockReset(); });

describe("a close-spelling search stopped at its time limit", () => {
  it("keeps the groups that hold every word typed", async () => {
    db.query.mockImplementation(async (text) => { if (isClose(text)) throw SLOW; return [HIT]; });
    expect((await searchOrgs("Maple Ridge Band Boosters", 10)).map((h) => h.ein)).toEqual([1]);
    expect(closeCalls()).toHaveLength(1);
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

// The December 23 load test sent "oak grove es pta atlanta" over and over. Each one found its group by word in a few
// milliseconds and then read thousands of rows for close spellings nobody needed, which is what queued.
describe("how much a search reads", () => {
  it("asks for no close spellings when a word hit reads much the same as what was typed", async () => {
    db.query.mockImplementation(async () => [CLEAR]);
    expect((await searchOrgs("Maple Ridge Band Boosters", 10)).map((h) => h.ein)).toEqual([2]);
    expect(CLEAR.sim).toBeGreaterThanOrEqual(CLEAR_WORD_HIT);
    expect(closeCalls()).toHaveLength(0);
  });
  it("asks for the closer spellings first, under its own time limit", async () => {
    db.query.mockImplementation(async (text) => (isClose(text) ? [HIT, NEAR] : [HIT]));
    expect((await searchOrgs("Maple Ridge Band Boosters", 10)).map((h) => h.ein)).toEqual([1, 3]);
    const calls = closeCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0].similarity).toBe(CLOSE_FIRST);
    expect(calls[0].ms).toBeLessThan(2500);
  });
  it("asks again at the wider setting only when nothing was found, which is the misspelled name", async () => {
    db.query.mockImplementation(async (text, _values, options) => (isClose(text) && options?.similarity === CLOSE_THEN ? [NEAR] : []));
    expect((await searchOrgs("Mapel Ridge Band Boosters", 10)).map((h) => h.ein)).toEqual([3]);
    expect(closeCalls().map((o) => o.similarity)).toEqual([CLOSE_FIRST, CLOSE_THEN]);
  });
  it("the first setting is the stricter one", () => {
    expect(CLOSE_FIRST).toBeGreaterThan(CLOSE_THEN);
  });
});
