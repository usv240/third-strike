import { describe, expect, it } from "vitest";
import { byUrgency } from "@/lib/urgency";

const row = (visible_status: string, file_by: string | null) => ({ org: { visible_status, filing: { file_by } }, looked: true });

describe("a district's list, most urgent first", () => {
  it("puts the nearest day first inside each status, whatever order the ZIP codes gave", () => {
    const rows = [
      row("one_year_missing", "2027-11-15"), row("two_years_missing", "2027-06-15"), row("two_years_missing", "2027-11-15"),
      row("all_good", "2027-05-17"), row("one_year_missing", "2027-01-15"), row("two_years_missing", "2027-05-17"),
      { org: null, looked: false }, { org: null, looked: true }, row("two_years_missing", null),
    ];
    expect(rows.sort(byUrgency).map((r) => (r.org ? `${r.org.visible_status} ${r.org.filing.file_by}` : r.looked ? "not found" : "waiting"))).toEqual([
      "two_years_missing null", "two_years_missing 2027-05-17", "two_years_missing 2027-06-15", "two_years_missing 2027-11-15",
      "one_year_missing 2027-01-15", "one_year_missing 2027-11-15", "all_good 2027-05-17", "not found", "waiting",
    ]);
  });
});
