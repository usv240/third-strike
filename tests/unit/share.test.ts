import { describe, expect, it } from "vitest";
import { shareMessage } from "@/lib/share";
import { SAMPLE } from "./fixtures";

const ORG = { ...SAMPLE, ein: 461234567, city: "Aberdeen", state: "SD" };
const URL = "https://third-strike.amplify.app/org/461234567";
const NOW = new Date("2026-12-22T12:00:00Z");

describe("send to the treasurer", () => {
  it("carries the card's status, the date to file by and the page, short enough for a text", () => {
    const m = shareMessage(ORG, URL, NOW);
    expect(m.text).toBe("Maple Ridge Band Boosters Inc (Aberdeen, SD, EIN 46-1234567): 2 years missing. File by May 17, 2027.");
    expect(m.subject).toBe("Maple Ridge Band Boosters Inc: 2 years missing");
    const sms = decodeURIComponent(m.sms.replace("sms:?&body=", ""));
    expect(sms).toBe(`${m.text} The steps and the IRS sources: ${URL}`);
    expect(sms.length).toBeLessThan(320);
    expect(decodeURIComponent(m.mailto)).toContain(`subject=${m.subject}&body=${m.text}`);
  });

  it("reads well for a group with nothing missing and no place on file", () => {
    const m = shareMessage({ ...ORG, status: "clear", missing: 0, city: null, state: null }, URL, NOW);
    expect(m.text).toMatch(/^Maple Ridge Band Boosters Inc \(EIN 46-1234567\): All good\. Filed for 2023\. Next form due /);
    expect(m.subject).toBe("Maple Ridge Band Boosters Inc: All good. Filed for 2023");
  });
});
