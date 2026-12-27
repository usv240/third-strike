import { describe, expect, it, vi } from "vitest";
import { SAMPLE } from "./fixtures";
import { passedNote } from "@/lib/explain";
import { passedNoteEs } from "@/lib/explain-es";
import { stillWaiting, type WatchFile } from "@/lib/irs-watch";

vi.mock("server-only", () => ({}));

const file = (key: string, posted_on: string, newer: boolean): WatchFile => ({ key, name: key, url: "", posted_on, loaded_on: null, newer });

describe("what the weekly watch found, held against what is loaded now", () => {
  const found = [file("bmf", "2026-12-07", false), file("epostcard", "2026-12-24", true)];
  it("still waits while the loaded list is older", () => {
    const r = stillWaiting(found, { bmf_date: "2026-12-08", epostcard_date: "2026-12-08", revocation_date: "2026-12-08" });
    expect(r.waiting.map((f) => f.key)).toEqual(["epostcard"]);
    expect(r.since).toEqual([]);
  });
  it("is done once that list is loaded, even before the watch runs again", () => {
    const r = stillWaiting(found, { bmf_date: "2026-12-08", epostcard_date: "2026-12-24", revocation_date: "2026-12-08" });
    expect(r.waiting).toEqual([]);
    expect(r.since.map((f) => f.key)).toEqual(["epostcard"]);
    expect(stillWaiting(found, null).waiting).toHaveLength(1);
  });
});

describe("a due date that passed between the master file and a newer e-Postcard list", () => {
  const org = { ...SAMPLE, status: "clear", missing: 0, cancel_on: "2028-12-15", as_of: "2026-12-08" } as typeof SAMPLE;
  const now = new Date("2026-12-27T17:00:00Z");
  it("names the newer list's date in both languages, and says nothing of it when the dates match", () => {
    expect(passedNote({ ...org, epostcard_date: "2026-12-24" }, now)).toContain("The newest e-Postcard list read here is dated December 24, 2026.");
    expect(passedNoteEs({ ...org, epostcard_date: "2026-12-24" }, now)).toContain("24 de diciembre de 2026");
    expect(passedNote({ ...org, epostcard_date: "2026-12-08" }, now)).not.toContain("e-Postcard list read here");
    expect(passedNote(org, now)).toContain("If it went in, a later IRS file shows it.");
  });
});
