// A short hash of the site's source (app, lib, components, content), with line endings made the same, so the live
// site and a checkout of the repository can say whether they hold the same code. The build stamps it into the site
// (GET /api/version); CI works it out from its checkout and waits until the live site matches before testing.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const DIRS = ["app", "lib", "components", "content"];
const KEEP = /\.(ts|tsx|mjs|js|css|json|md)$/;

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (KEEP.test(name)) out.push(p);
  }
}

export function sourceHash(root = process.cwd()) {
  const files = [];
  for (const d of DIRS) {
    try { walk(join(root, d), files); } catch { /* a missing folder adds nothing */ }
  }
  const h = createHash("sha256");
  for (const f of files.map((p) => relative(root, p).split(sep).join("/")).sort()) {
    h.update(f + "\n");
    h.update(readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n"));
    h.update("\n");
  }
  return h.digest("hex").slice(0, 16);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(sep).join("/").split("/").pop())) console.log(sourceHash());
