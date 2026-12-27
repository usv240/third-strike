import { beforeEach, describe, expect, it, vi } from "vitest";

// How a name on a pasted list is looked up. In the seven days to December 25, 2026 the list checker's name query ran
// 123 times in production and averaged 2.3 seconds, because one search read every group whose spelling was at all
// close (the Postgres default of 0.3). It now asks in up to three steps and stops at the first that answers:
// the word index, then close spellings at 0.45, then at 0.3 only when the tighter search found nothing.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[], _options?: unknown): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query, queryWith: db.query, isTimeout: (e: unknown) => (e as { code?: string })?.code === "57014" }));

import { NEAR_EXACT, matchList, nameLookups } from "@/lib/match";
import { CLOSE_FIRST, CLOSE_THEN } from "@/lib/match-confidence";

type Options = { ms: number; similarity?: number } | undefined;
const isClose = (text: string) => text.includes("operator(extensions.%)");
const row = (ein: number, display_name: string, nameSim: number, cityBonus = 0, city = "Decatur") => ({
  ein, display_name, name: display_name.toUpperCase(), sort_name: null, city, state: "GA", zip5: "30030", status: "two", missing: 2,
  score: nameSim + cityBonus, cityBonus, nameSim,
});
/** The searches one lookup made, in order: "words", or the closeness a spelling search ran at. */
const steps = () => db.query.mock.calls.map(([text, , options]) => (isClose(text) ? (options as Options)?.similarity : "words"));

beforeEach(() => { db.query.mockReset(); db.query.mockImplementation(async () => []); });

describe("looking a name up", () => {
  it("stops at the word index when a group carries every word and reads almost the same", async () => {
    db.query.mockImplementation(async (text) => (isClose(text) ? [] : [row(1, "Maple Ridge Band Boosters", NEAR_EXACT + 0.1)]));
    const [r] = await matchList([{ name: "Maple Ridge Band Boosters Inc" }]);
    expect(steps()).toEqual(["words"]);
    expect(r.match?.ein).toBe(1);
  });

  it("goes on to close spellings when the word index answer is not close enough", async () => {
    db.query.mockImplementation(async (text) => (isClose(text) ? [row(2, "Maple Ridge Band Booster Club", 0.7)] : [row(1, "Maple Ridge Band Parents", NEAR_EXACT - 0.2)]));
    await matchList([{ name: "Maple Ridge Band Boosters" }]);
    expect(steps()).toEqual(["words", CLOSE_FIRST]);
  });

  it("does not trust the word index answer when a city was typed and the group is somewhere else", async () => {
    db.query.mockImplementation(async (text) => (isClose(text) ? [row(2, "Maple Ridge Band Boosters", 0.95, 0.25)] : [row(1, "Maple Ridge Band Boosters", 0.95, 0, "Macon")]));
    const [r] = await matchList([{ name: "Maple Ridge Band Boosters", city: "Decatur" }]);
    expect(steps()).toEqual(["words", CLOSE_FIRST]);
    expect(r.match?.ein).toBe(2);
  });

  it("asks at the looser closeness only when the tighter search found nothing", async () => {
    db.query.mockImplementation(async (text, _values, options) => (isClose(text) && (options as Options)?.similarity === CLOSE_THEN ? [row(3, "Maple Ridge Band Boosters", 0.4)] : []));
    const [r] = await matchList([{ name: "Mapel Rigde Bnad Boosters" }]);
    expect(steps()).toEqual(["words", CLOSE_FIRST, CLOSE_THEN]);
    expect(r.candidates.length + (r.match ? 1 : 0)).toBeGreaterThan(0);
  });

  it("runs the tighter search first, and it is tighter than the Postgres default", () => {
    expect(CLOSE_FIRST).toBeGreaterThan(CLOSE_THEN);
    expect(CLOSE_THEN).toBe(0.3);
  });

  it("gives each search its own 8 second limit", async () => {
    await matchList([{ name: "Maple Ridge Band Boosters" }]);
    const limits = db.query.mock.calls.map(([, , options]) => (options as Options)?.ms);
    expect(limits).toEqual([8000, 8000, 8000]);
  });

  it("tries a name once more when a search fails, then passes the failure on", async () => {
    const stopped = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
    let n = 0;
    db.query.mockImplementation(async () => { n++; if (n === 1) throw stopped; return []; });
    await expect(matchList([{ name: "Maple Ridge Band Boosters" }])).resolves.toHaveLength(1);
    db.query.mockImplementation(async () => { throw stopped; });
    await expect(matchList([{ name: "Maple Ridge Band Boosters" }])).rejects.toBe(stopped);
  });

  it("looks an EIN up through its index and never searches by name for it", async () => {
    db.query.mockImplementation(async (text) => (/o\.ein = any/.test(text) ? [row(123456789, "Maple Ridge Band Boosters", 1)] : []));
    const [r] = await matchList([{ ein: "12-3456789" }]);
    expect(r.confidence).toBe("exact");
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(nameLookups([{ ein: "12-3456789" }, { name: "Maple Ridge Band Boosters" }, { name: "12-3456789" }, { name: "x" }])).toBe(1);
  });
});
