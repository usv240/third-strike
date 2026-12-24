import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { openapi, VISIBLE_STATUS_CODES } from "@/lib/openapi";

const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

describe("web app manifest", () => {
  const m = manifest();

  it("names the site and opens on the home page", () => {
    expect(m.name).toBe("Third Strike");
    expect(m.short_name).toBe("Third Strike");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.description).toMatch(/yearly IRS form/);
    // Copy rules: plain punctuation only.
    expect(JSON.stringify(m)).not.toMatch(/[\u2013\u2014\u00b7]/);
  });

  it("takes its colours from the light theme's paper token", () => {
    const css = readFileSync(root("app/globals.css"), "utf8");
    // The first --paper in the file is the light theme's; the dark theme sets its own further down.
    const paper = /--paper:\s*(#[0-9a-f]{6})/.exec(css)?.[1];
    expect(paper).toBeDefined();
    expect(m.background_color).toBe(paper);
    expect(m.theme_color).toBe(paper);
  });

  it("points only at icons the app serves", () => {
    const served: Record<string, string> = { "/icon.svg": "app/icon.svg", "/apple-icon": "app/apple-icon.tsx", "/favicon.ico": "app/favicon.ico" };
    expect(m.icons?.length).toBe(3);
    for (const icon of m.icons ?? []) {
      expect(served[icon.src], icon.src).toBeDefined();
      expect(existsSync(root(served[icon.src])), icon.src).toBe(true);
    }
    // The size the manifest gives for the apple icon is the size that file draws.
    expect(readFileSync(root("app/apple-icon.tsx"), "utf8")).toContain("width: 180, height: 180");
  });
});

describe("favicon.ico", () => {
  it("is a real .ico file with the 16, 32 and 48 pixel sizes the manifest lists", () => {
    const ico = readFileSync(root("app/favicon.ico"));
    expect([...ico.subarray(0, 4)]).toEqual([0, 0, 1, 0]);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => `${ico[6 + 16 * i]}x${ico[7 + 16 * i]}`);
    expect(sizes.sort().join(" ")).toBe("16x16 32x32 48x48");
    expect(manifest().icons?.find((i) => i.src === "/favicon.ico")?.sizes).toBe("16x16 32x32 48x48");
    // Each image sits inside the file, where its directory entry says.
    for (let i = 0; i < count; i++) expect(ico.readUInt32LE(6 + 16 * i + 12) + ico.readUInt32LE(6 + 16 * i + 8)).toBeLessThanOrEqual(ico.length);
  });
});

describe("the statuses /developers counts", () => {
  it("are the list the OpenAPI document gives for visible_status", () => {
    const org = openapi("https://example.test").components.schemas.Org;
    expect(org.properties.visible_status.enum).toBe(VISIBLE_STATUS_CODES);
    expect(new Set(VISIBLE_STATUS_CODES).size).toBe(VISIBLE_STATUS_CODES.length);
  });

  it("are counted on the page, with no number written by hand", () => {
    const page = readFileSync(root("app/developers/page.tsx"), "utf8");
    expect(page).toContain("one of the {VISIBLE_STATUS_CODES.length} statuses the site uses");
    expect(page).not.toMatch(/one of the (five|seven|\d+) statuses/);
  });
});

// December 24, 2026: with every state loaded, folding each candidate's name inside the query took 0.8 seconds. The
// folded name is a stored column now (migration 20261224130258), and these three files must keep reading it.
it("a search reads the stored folded name and never folds a row's name inside the query", () => {
  for (const file of ["lib/org.ts", "lib/match.ts", "lib/district.ts"]) {
    const src = readFileSync(root(file), "utf8");
    expect(src, file).not.toMatch(/ts_unaccent\(lower\((o\.)?display_name\)\)/);
  }
  const org = readFileSync(root("lib/org.ts"), "utf8");
  expect(org).toContain("g.fold");
  expect(org).toContain("c.fold");
  expect(org).toContain("o.fold operator(extensions.%)");
});
