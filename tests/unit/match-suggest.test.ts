import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The name reader on the list checker's route. Off, the answer is what it always was. On, a row the rules were not
// sure of may carry `suggested`: the EIN of one of the groups the database found, never anything else, and the match
// and the confidence stay as the rules set them.
const m = vi.hoisted(() => ({
  matchList: vi.fn(),
  converseJson: vi.fn(),
  countUse: vi.fn(async () => ({ mine: 1, site: 1 })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }));
vi.mock("@/lib/match", () => ({ matchList: m.matchList, nameLookups: () => 0 }));
vi.mock("@/lib/debate-store", () => ({ countMine: async () => 1, countUse: m.countUse }));
vi.mock("@/lib/api", () => ({ siteOrigin: () => "https://example.test", toApiOrg: (o: { ein: number; display_name: string }) => ({ ein: `EIN-${o.ein}`, name: o.display_name }) }));
vi.mock("@/lib/db", () => ({ query: async () => [], queryLong: async () => [], queryWith: async () => [], isTimeout: () => false }));
vi.mock("@/lib/ai/bedrock", () => ({ converseJson: m.converseJson, MODELS: { debate: "a", referee: "b" } }));

import { POST } from "@/app/api/app/match/route";

const group = (ein: number, display_name: string) => ({ ein, name: display_name.toUpperCase(), display_name, city: "Atlanta", state: "GA" });
const band = group(1, "Lakeside High School Band Boosters");
const athletics = group(2, "Lakeside High School Athletic Boosters");
const items = [{ name: "LHS band boosters" }, { name: "Lakeside athletics" }, { ein: "58-1234567" }];
const found = [
  { input_index: 0, match: null, confidence: "low", candidates: [athletics, band] },
  { input_index: 1, match: athletics, confidence: "medium", candidates: [athletics, band] },
  { input_index: 2, match: band, confidence: "exact", candidates: [] },
];
const usage = { role: "name-reader", model: "b", input_tokens: 1, output_tokens: 1, ms: 1, cost_usd: 0 };
const ask = async () => {
  const res = await POST(new Request("https://example.test/api/app/match", { method: "POST", headers: { "content-type": "application/json", "user-agent": "third-strike-load-test" }, body: JSON.stringify({ items }) }));
  return { status: res.status, body: (await res.json()) as { results: { i: number; confidence: string; match: { ein: string } | null; candidates: { ein: string }[]; suggested?: string | null }[] } };
};

beforeEach(() => {
  m.matchList.mockReset().mockResolvedValue(found);
  m.converseJson.mockReset();
  m.countUse.mockReset().mockResolvedValue({ mine: 1, site: 1 });
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("with the name reader off", () => {
  it("calls no model and the answer has no suggestion in it", async () => {
    const { status, body } = await ask();
    expect(status).toBe(200);
    expect(m.converseJson).not.toHaveBeenCalled();
    for (const r of body.results) expect("suggested" in r).toBe(false);
  });
});

describe("with the name reader on", () => {
  beforeEach(() => { vi.stubEnv("AI_NAME_READER", "on"); });

  it("adds the group the model named, and leaves the match and the confidence as the rules set them", async () => {
    m.converseJson.mockResolvedValue({ data: { picks: [{ row: 1, choice: "B" }, { row: 2, choice: "none" }] }, usage });
    const { body } = await ask();
    expect(m.converseJson).toHaveBeenCalledTimes(1);
    expect(body.results.map((r) => [r.i, r.confidence, r.match?.ein ?? null, r.suggested])).toEqual([
      [0, "low", null, "EIN-1"],
      [1, "medium", "EIN-2", null],
      [2, "exact", "EIN-1", null],
    ]);
  });

  it("sends the model only the rows the rules were not sure of, with no EIN", async () => {
    m.converseJson.mockResolvedValue({ data: { picks: [] }, usage });
    await ask();
    const sent = (m.converseJson.mock.calls[0] as [{ user: string }])[0].user;
    expect(sent).toContain("Row 1.");
    expect(sent).toContain("Row 2.");
    expect(sent).not.toContain("Row 3.");
    expect(sent).not.toContain("1234567");
  });

  it("drops an answer that is not one of the groups offered", async () => {
    m.converseJson.mockResolvedValue({ data: { picks: [{ row: 1, choice: "C" }, { row: 2, choice: "581234567" }, { row: 3, choice: "A" }] }, usage });
    const { body } = await ask();
    expect(body.results.map((r) => r.suggested)).toEqual([null, null, null]);
  });

  it("goes on with no suggestions when the model errors", async () => {
    m.converseJson.mockRejectedValue(new Error("ThrottlingException"));
    const { status, body } = await ask();
    expect(status).toBe(200);
    expect(body.results.map((r) => r.suggested)).toEqual([null, null, null]);
    expect(body.results.map((r) => r.confidence)).toEqual(["low", "medium", "exact"]);
  });

  it("calls no model once the day's allowance is used, or when no row needs reading", async () => {
    m.countUse.mockResolvedValue({ mine: 1, site: 401 });
    expect((await ask()).body.results.map((r) => r.suggested)).toEqual([null, null, null]);
    m.countUse.mockResolvedValue({ mine: 61, site: 1 });
    await ask();
    m.countUse.mockResolvedValue({ mine: 1, site: 1 });
    m.matchList.mockResolvedValue([found[2]]);
    await ask();
    expect(m.converseJson).not.toHaveBeenCalled();
  });
});
