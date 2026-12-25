import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The site's own rules in globals.css sit outside Tailwind's layers, so a `margin: 0` there beats every spacing class
// in the markup without a word. Thirty places had lost their spacing that way (December 24, 2026).
const css = readFileSync("app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const zeroed = new Set(
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /(?:^|;)\s*margin\s*:\s*0\s*(?:;|$)/.test(body))
    .flatMap(([, selectors]) => selectors.split(","))
    .map((s) => /^\.([\w-]+)$/.exec(s.trim())?.[1])
    .filter((c): c is string => !!c),
);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []);
}

describe("spacing classes", () => {
  it("take effect wherever they are written", () => {
    const lost: string[] = [];
    for (const f of [...files("app"), ...files("components")]) {
      for (const [, a, b] of readFileSync(f, "utf8").matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
        const classes = (a ?? b).split(/\s+/);
        if (classes.some((c) => /^-?m[tby]-/.test(c)) && classes.some((c) => zeroed.has(c))) lost.push(`${f}: ${a ?? b}`);
      }
    }
    expect(lost).toEqual([]);
  });
});
