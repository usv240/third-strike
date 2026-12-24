import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const sql = readdirSync(root("migrations")).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(root(`migrations/${f}`), "utf8")).join("\n");

describe("what the database can hold about a person", () => {
  it("has no column for an email address, a phone number or a network address", () => {
    expect(sql).toContain("create table public.feedback");
    const columns = [...sql.matchAll(/^\s+(?:add column )?([a-z_]+)\s+(?:text|varchar|citext|inet|bytea|jsonb)\b/gim)].map((m) => m[1].toLowerCase());
    expect(columns.length).toBeGreaterThan(20);
    expect(columns.filter((c) => /e_?mail|phone|^ip$|ip_addr|address/.test(c))).toEqual([]);
  });

  it("stores an API key as its SHA-256 hash, never the key", () => {
    const api = readFileSync(root("lib/api.ts"), "utf8");
    expect(api).toContain('createHash("sha256").update(key).digest()');
    const insert = /insert into public\.api_key \(([^)]*)\)[\s\S]*?\[([^\]]*)\]/.exec(api);
    expect(insert?.[1]).toBe("prefix, hash, daily_limit, expires_at");
    expect(insert?.[2]).toMatch(/^prefix, hashKey\(key\),/);
  });
});
