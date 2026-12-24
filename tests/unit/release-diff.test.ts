import { describe, expect, it } from "vitest";
import { diffLine, releaseDiff, reviewGates, type ReleaseSummary } from "@/lib/release-diff";

const live: ReleaseSummary = {
  as_of: "2026-12-08",
  built_at: "2026-12-24T11:00:00Z",
  groups: 1000,
  cancelled: 200,
  by_label: { "All good": 700, "1 year missing": 200, "2 years missing": 100 },
  by_state: { GA: 600, TX: 400 },
  checksum: "aaaaaaaaaaaaaaaa",
};

describe("a build waiting in preview, against the live site", () => {
  it("reads as the same release only when files, counts and the row checksum all agree", () => {
    expect(releaseDiff({ ...live, built_at: "2026-12-25T09:00:00Z" }, live).same).toBe(true);
    // Same counts, one group's date moved: the checksum is what tells them apart.
    const moved = releaseDiff({ ...live, checksum: "bbbbbbbbbbbbbbbb" }, live);
    expect(moved.same).toBe(false);
    expect(diffLine(moved)).toBe("The counts match and some groups' dates differ.");
  });

  it("lists the change per label, largest first, and the fewest groups that can have moved", () => {
    const next: ReleaseSummary = {
      ...live,
      as_of: "2027-01-12",
      groups: 1010,
      cancelled: 195,
      by_label: { "All good": 690, "1 year missing": 195, "2 years missing": 120, "Last day passed": 5 },
      by_state: { GA: 605, TX: 405 },
      checksum: "cccccccccccccccc",
    };
    const d = releaseDiff(next, live);
    expect(d.same).toBe(false);
    expect(d.sameFiles).toBe(false);
    expect(d.labels[0]).toEqual({ label: "2 years missing", change: 20 });
    // 25 gained and 15 lost across labels; 10 of the gains are groups new to the build.
    expect(d.movedAtLeast).toBe(15);
    expect(d.statesChanged).toBe(2);
    expect(diffLine(d)).toBe("+10 groups; -5 cancelled groups; 2 years missing +20; All good -10; 1 year missing -5; Last day passed +5; 2 states' counts change.");
    expect(reviewGates(next, live).every((g) => g.ok)).toBe(true);
  });

  it("holds a build that drops a state, shrinks past 5% or reads older files", () => {
    const next: ReleaseSummary = { ...live, as_of: "2026-11-10", groups: 600, by_label: { "All good": 600 }, by_state: { GA: 600 } };
    const held = reviewGates(next, live).filter((g) => !g.ok).map((g) => g.name);
    expect(held).toEqual(["Files are no older", "Total within 5%", "Every loaded state is there", "No label loses more than a fifth"]);
  });

  it("writes plain punctuation only", () => {
    const d = releaseDiff({ ...live, groups: 990, by_state: { GA: 590, TX: 400 } }, live);
    expect(diffLine(d)).not.toMatch(/[\u2013\u2014\u00b7]/);
    expect(diffLine(d)).toBe("-10 groups; 1 state's count changes.");
  });
});
