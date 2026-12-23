import { describe, expect, it } from "vitest";
import { budgetLeft, requestLine, SLO } from "@/lib/metrics-format";

describe("the request line in the runtime log", () => {
  it("carries the route pattern, status and timings, and nothing a visitor typed", () => {
    const line = JSON.parse(requestLine("/api/app/search", "GET", 200, 84, 31));
    expect(line).toEqual({ metric: "request", route: "/api/app/search", method: "GET", status: 200, ms: 84, db_ms: 31, error: false });
  });
  it("marks a server error only for a 5xx reply", () => {
    expect(JSON.parse(requestLine("/x", "GET", 503, 1, 0)).error).toBe(true);
    expect(JSON.parse(requestLine("/x", "GET", 429, 1, 0)).error).toBe(false);
    expect(JSON.parse(requestLine("/x", "GET", 404, 1, 0)).error).toBe(false);
  });
});

describe("the error budget", () => {
  it("is whole with no errors, half spent at half the allowance, and empty past it", () => {
    expect(budgetLeft(10_000, 0)).toBe(1);
    expect(budgetLeft(10_000, 25)).toBeCloseTo(0.5);
    expect(budgetLeft(10_000, 60)).toBeLessThan(0);
    expect(budgetLeft(0, 0)).toBeNull();
    expect(SLO.availability).toBe(0.995);
  });
});
