import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { SHELL } from "@/components/shell/lang";
import { STATS, headline, lead, schoolBoth } from "@/content/stats";
import { VIDEO, videoLink } from "@/content/video";

// What the pages claim, held to the counts they come from. Each share is shown with its count and its test, so a
// reader never meets a bare percentage, and the figures two pages share cannot drift apart.

describe("the headline figures", () => {
  const h = headline();
  it("lead with the share of cancelled groups found first, against the usual three-year count", () => {
    expect(h.found).toEqual({ n: 1926, of: 2570, pct: 75 });
    expect(h.usual).toEqual({ n: 1080, of: 2570, pct: 42 });
  });
  it("give the share of flags that were right once for one test and once for both, each with its own count", () => {
    expect(h.right).toEqual({ n: 1928, of: 3042, pct: 63 });
    expect(h.rightBoth).toEqual({ n: 3590, of: 5650, pct: 64 });
    // Both tests together are the two tests added up, so the two figures cannot disagree.
    const [a, b] = STATS.backtest;
    expect(h.rightBoth.n - h.right.n).toBe(b.revokedA + b.revokedB);
    expect(h.rightBoth.of - h.right.of).toBe(b.flaggedA + b.flaggedB);
    expect(h.right.n).toBe(a.revokedA + a.revokedB);
  });
  it("say where the lead over the usual count comes from, and the two parts add up", () => {
    const l = lead();
    expect(l).toEqual({ filedBefore: 1150, usual: 1080, neverFiled: 776, all: 1926 });
    // backtest_ab.py counts the never-filed groups on its own, and gives the same number.
    expect(STATS.backtest[0].revokedB).toBe(l.neverFiled);
  });
  it("give the school test's weak half beside its strong one, on the page that quotes it", () => {
    const s = schoolBoth();
    expect(s).toEqual({ cancelled: 128, found: 92, usual: 58, listed: 227, listedCancelled: 92, filedBefore: 181, filedInTime: 87 });
    const page = readFileSync(join(process.cwd(), "app", "for-districts", "page.tsx"), "utf8");
    expect(page).toContain("S.listedCancelled");
    expect(page).toContain("/proof/method#schools");
  });
  it("keep the counts the pages quote beside them", () => {
    expect(STATS.national.twoMissing).toBe(67037);
    expect(STATS.baselines[0].usual.gapDays).toBe(135);
    expect(STATS.pilot.jan.n + STATS.pilot.feb.n).toBe(47);
  });
});

describe("the demo video link", () => {
  it("shows nothing until a full https address is set", () => {
    expect(videoLink({ url: "", label: "x" })).toBeNull();
    expect(videoLink({ url: "   ", label: "x" })).toBeNull();
    expect(videoLink({ url: "http://example.com/v", label: "x" })).toBeNull();
    expect(videoLink({ url: "https://", label: "x" })).toBeNull();
    expect(videoLink({ url: "https://example", label: "x" })).toBeNull();
    expect(videoLink({ url: "javascript:alert(1)", label: "x" })).toBeNull();
  });
  it("gives the link once there is one, with spaces trimmed", () => {
    expect(videoLink({ url: " https://example.com/watch?v=1 ", label: "Watch" })).toEqual({ href: "https://example.com/watch?v=1", label: "Watch" });
  });
  it("names no length, so the words fit whatever is recorded", () => {
    expect(VIDEO.label).not.toMatch(/minute|\d/);
  });
});

describe("the top row and the footer", () => {
  it("keeps the top row to four pages", () => {
    expect(SHELL.en.nav.map((n) => n.href)).toEqual(["/check", "/for-districts", "/proof", "/stack"]);
    expect(SHELL.es.nav.length).toBeLessThanOrEqual(4);
  });
  it("keeps the pages that left the top row within reach of the footer, in both languages", () => {
    for (const lang of ["en", "es"] as const) {
      const hrefs = new Set(SHELL[lang].footer.columns.flatMap((c) => c.links.map((l) => l.href)));
      for (const href of ["/learn", "/developers", "/change-the-answer", "/proof/method"]) expect(hrefs.has(href), `${lang} ${href}`).toBe(true);
    }
  });
  it("says competition, as the documents do", () => {
    for (const lang of ["en", "es"] as const) {
      const f = SHELL[lang].footer;
      expect([...f.notes, f.licence, f.credits].join(" ")).not.toMatch(/hackathon/i);
    }
    expect(SHELL.en.footer.notes.join(" ")).toContain("Made for the Amplify Your Ideas competition.");
  });
  it("lists the method page in the sitemap", () => {
    expect(sitemap().some((p) => p.url.endsWith("/proof/method"))).toBe(true);
  });
});

// The words the claim pass took out of the pages. The folders of the status page, the list checker and the API
// are held by their own tests.
const SKIP = [join("app", "api"), join("app", "status"), join("app", "bring-your-list")];
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (SKIP.some((s) => relative(process.cwd(), path).startsWith(s))) continue;
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(tsx?|css)$/.test(name)) out.push(path);
  }
  return out;
}

describe("the copy of the pages", () => {
  const files = ["app", "components", "content"].flatMap((d) => sources(join(process.cwd(), d)));
  const GONE: [RegExp, string][] = [
    [/hackathon/i, "the word is competition"],
    [/outside audit/i, "an AI agent reviewed the site; no outside body did"],
    [/99\.8\s?%/, "the exact-day share is close to true by construction and is not a headline"],
    [/48,736/, "the count of groups with two years missing is 67,037"],
    [/\b(40\.8|28\.8)\s?%/, "the school shares are 50.6% and 32.9%, a stand-in measure"],
    [/neither the (code|AI) nor/i, "a new migration can change the rule, in public"],
    [/high-poverty/i, "free meals for all is a stand-in for need, not a poverty rate"],
    [/the first (tool|site) to/i, "others already count missed years"],
  ];
  it("holds no claim the claim pass removed", () => {
    expect(files.length).toBeGreaterThan(50);
    for (const path of files) {
      const text = readFileSync(path, "utf8");
      for (const [gone, why] of GONE) expect(gone.test(text), `${relative(process.cwd(), path).split(sep).join("/")}: ${why}`).toBe(false);
    }
  });
  it("quotes the IRS on its own list wherever a page dates a cancellation from the test", () => {
    const caveat = "System limitations cause some inaccurate revocation dates.";
    // A sentence in a page may run over two lines of source.
    for (const page of [join("app", "page.tsx"), join("app", "proof", "page.tsx"), join("app", "proof", "method", "page.tsx"), join("app", "tour", "page.tsx")]) {
      expect(readFileSync(join(process.cwd(), page), "utf8").replace(/\s+/g, " "), page).toContain(caveat);
    }
  });
});
