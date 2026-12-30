import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEPLOY } from "@/content/deploy-timed";
import { MODEL_USE } from "@/content/model-use";
import { NOT_DECIDED } from "@/content/not-decided";

const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const COPY = new RegExp(["2013", "2014", "00b7"].map((c) => String.fromCharCode(parseInt(c, 16))).join("|"));
// An import of the AI modules or the Bedrock client, in TypeScript or Python.
const AI = /from ["'][^"']*(?:\/ai\/|bedrock)[^"']*["']|^import boto3/m;

describe("where a model is used, and where it is not", () => {
  it("has one row for each part, in order", () => {
    expect(MODEL_USE.map((r) => r.part)).toEqual([
      "Years missing and the last day to file", "The status label", "The printed and signed card", "The plain-words summary",
      "The second opinion", "The handover note", "The Spanish pages", "The name search", "The district tool", "The reminders",
    ]);
  });

  it("names only files that exist", () => {
    for (const r of MODEL_USE) for (const f of r.files) expect(existsSync(root(f)), f).toBe(true);
  });

  it("says no model only where the code imports no AI module", () => {
    for (const r of MODEL_USE.filter((x) => x.model === null)) {
      for (const f of r.files.filter((x) => /\.(ts|py)$/.test(x) && !x.startsWith("tests/"))) {
        expect(AI.test(readFileSync(root(f), "utf8")), `${r.part}: ${f}`).toBe(false);
      }
    }
  });

  it("says a model where the code calls Amazon Bedrock", () => {
    for (const part of ["The second opinion", "The handover note"]) {
      const r = MODEL_USE.find((x) => x.part === part)!;
      expect(r.model).toBe("Amazon Bedrock");
      expect(readFileSync(root(r.files[0]), "utf8")).toMatch(/converseJson/);
    }
    // The name reader is off unless switched on, and the row says so.
    expect(readFileSync(root("lib/ai/name-reader.ts"), "utf8")).toMatch(/AI_NAME_READER === "on"/);
    expect(MODEL_USE.find((x) => x.part === "The name search")!.model).toMatch(/if switched on/);
  });

  it("keeps to the copy rules", () => {
    expect(JSON.stringify(MODEL_USE)).not.toMatch(COPY);
    expect(JSON.stringify(NOT_DECIDED)).not.toMatch(COPY);
  });
});

describe("what the card does not decide", () => {
  it("gives each thing left to the treasurer a step to take instead", () => {
    expect(NOT_DECIDED.length).toBeGreaterThanOrEqual(6);
    for (const x of NOT_DECIDED) {
      expect(x.what.length).toBeGreaterThan(0);
      expect(x.instead.length).toBeGreaterThan(0);
      expect(Boolean(x.href) === Boolean(x.link), x.what).toBe(true);
    }
  });

  it("quotes the IRS caveat word for word, as the other pages do", () => {
    const quote = "System limitations cause some inaccurate revocation dates.";
    expect(NOT_DECIDED.some((x) => x.why.includes(quote))).toBe(true);
    expect(readFileSync(root("docs/RULES.md"), "utf8")).toContain(quote);
  });
});

describe("a deploy, timed, on /stack", () => {
  it("copies its figures from the saved deploy output", () => {
    const log = readFileSync(root(DEPLOY.log), "utf8");
    expect(log).toContain("December 18, 2026");
    expect(DEPLOY.on).toBe("2026-12-18");
    expect(log).toContain(`Migrations applied in ${DEPLOY.migrations.replace(" ", "")} (${DEPLOY.applied})`);
    expect(log).toContain(`Built in ${DEPLOY.built.replace(" ", "")}`);
    expect(log).toContain(`Deployed in ${DEPLOY.deployed.replace(" ", "")}`);
    expect(log).toContain(`Deployment succeeded! (${DEPLOY.total.replace(" ", "")})`);
    expect(log).toMatch(/deploy -e production/);
  });
});
