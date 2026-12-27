import { describe, expect, it } from "vitest";
import { TILES, figures, shade } from "@/lib/state-map";
import { STATE_NAME } from "@/lib/states";

describe("the state map", () => {
  it("gives every state, DC and Puerto Rico one square of its own", () => {
    expect(TILES.map((t) => t.state).sort()).toEqual(Object.keys(STATE_NAME).sort());
    expect(new Set(TILES.map((t) => `${t.row}:${t.col}`)).size).toBe(TILES.length);
    expect(TILES.every((t) => t.col >= 1 && t.col <= 11 && t.row >= 1 && t.row <= 8)).toBe(true);
  });

  const rows = [
    { state: "GA", inFile: 1000, dates: [["2027-02-16", 5], ["2026-12-15", 10], ["2027-01-15", 20], ["2027-05-17", 12], [null, 3]] as [string | null, number][] },
    { state: "XX", inFile: 10, dates: [["2027-01-15", 1]] as [string, number][] },
  ];

  it("counts every group, one with no settled day included, and looks only ahead for the next last day", () => {
    const [ga, ...rest] = figures(rows, "2026-12-27");
    expect(rest).toEqual([]);
    expect(ga).toMatchObject({ two: 50, share: 5, next: { day: "2027-01-15", groups: 20 }, soon: 25 });
  });

  it("still counts a group on its last day, and moves on the day after", () => {
    expect(figures(rows, "2027-01-15")[0].next?.day).toBe("2027-01-15");
    expect(figures(rows, "2027-01-16")[0].next?.day).toBe("2027-02-16");
    expect(figures(rows, "2027-05-18")[0].next).toBeNull();
  });

  it("puts a share on an edge in the darker shade", () => {
    expect([2.4, 2.5, 2.9, 3, 3.5, 4, 9].map(shade)).toEqual([0, 1, 1, 2, 3, 4, 4]);
  });
});
