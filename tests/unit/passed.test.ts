import { describe, expect, it } from "vitest";
import { cardCopy, meaning, passedSinceFile, timeline, type OrgLike } from "@/lib/explain";
import { factSheet } from "@/lib/facts";
import { fold } from "@/lib/ics";

// A group that filed for the year ending July 2025: its next form was due December 15, 2026, a week after the
// IRS file of December 8, 2026. On the build day, December 20, that date had passed, so the stored next due date
// is December 15, 2027.
const CLEAR: OrgLike = {
  display_name: "Sample Booster Club", name: "SAMPLE BOOSTER CLUB", status: "clear", missing: 0, rule: "A",
  latest_period: 202507, ruling_ym: 201001, next_due: "2027-12-15", file_by: "2027-12-15",
  cancel_on: "2028-12-15", extended_last_day: null, revoked_on: null, reinstated_on: null,
  filing_req: 2, pf_filing_req: null, as_of: "2026-12-08",
};
const DEC20 = new Date("2026-12-20T17:00:00Z");

describe("a due date that passed after the IRS file date", () => {
  it("is named, not skipped", () => {
    expect(passedSinceFile(CLEAR, DEC20)).toEqual(["2026-12-15"]);
    expect(cardCopy(CLEAR, DEC20).note).toMatch(/^The tax year 2025 form was due December 15, 2026, after the IRS file date\. If it went in, a later IRS file shows it\./);
    expect(meaning(CLEAR, DEC20).join(" ")).toMatch(/December 15, 2026/);
    const cells = timeline(CLEAR, DEC20);
    expect(cells.find((c) => c.kind === "passed")?.detail).toMatch(/^Was due December 15, 2026, after the IRS file of December 8, 2026\./);
    expect(cells.filter((c) => c.kind === "due")).toHaveLength(1);
  });
  it("gives a Form 990 filer the six more months that Form 8868 allows", () => {
    expect(cardCopy({ ...CLEAR, filing_req: 1 }, DEC20).note).toMatch(/With Form 8868, the request for more time, filed by then, the group has until June 15, 2027\. If not, filing it now keeps the record clear\.$/);
  });
  it("waits for the last day to file, which a weekend or holiday moves", () => {
    expect(passedSinceFile(CLEAR, new Date("2026-12-15T17:00:00Z"))).toEqual([]);
  });
  it("is left alone for dates before the file, and for groups whose status already covers it", () => {
    expect(passedSinceFile({ ...CLEAR, as_of: "2026-12-16" }, DEC20)).toEqual([]);
    expect(passedSinceFile({ ...CLEAR, status: "two_recent", missing: 2 }, DEC20)).toEqual([]);
    expect(passedSinceFile({ ...CLEAR, status: "not_required" }, DEC20)).toEqual([]);
  });
  it("tells a group one year behind that a second date has passed", () => {
    const one = { ...CLEAR, status: "one", missing: 1, latest_period: 202407, cancel_on: "2027-12-15" };
    expect(passedSinceFile(one, DEC20)).toEqual(["2026-12-15"]);
    expect(cardCopy(one, DEC20).note).toMatch(/^A second form, for tax year 2025, was due December 15, 2026/);
  });
  it("puts the third missing year on the fact sheet of a group past its last day", () => {
    const three = { ...CLEAR, status: "three_pending", missing: 3, next_due: null, file_by: null, cancel_on: "2026-10-15", group_exemption: null };
    const text = factSheet(three).map((f) => f.text).join(" ");
    expect(text).toMatch(/which was due October 15, 2026\./);
    expect(text).toMatch(/The last day, October 15, 2026, has passed in the IRS file/);
  });
});

describe("calendar lines", () => {
  it("fold at 75 octets, with each continuation starting with a space", () => {
    const line = `DESCRIPTION:${"x".repeat(200)}`;
    const parts = fold(line).split("\r\n");
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((p) => new TextEncoder().encode(p).length <= 75)).toBe(true);
    expect(parts.slice(1).every((p) => p.startsWith(" "))).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });
});
