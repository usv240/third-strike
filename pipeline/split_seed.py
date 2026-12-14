"""Split a seed file into parts small enough for `local backend seed --file`.

The local backend rejects a seed request above about 900 KB (HTTP 413), so the
committed Georgia slice ships as parts. Splits only between statements, so each
part runs on its own and in order.

  python -I pipeline/split_seed.py seed/georgia.sql --max-kb 800
"""
from __future__ import annotations

import argparse
import os


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--max-kb", type=int, default=800)
    a = ap.parse_args()
    with open(a.src, encoding="utf-8") as f:
        lines = f.read().split("\n")
    header = [l for l in lines[:2] if l.startswith("--")]
    statements: list[str] = []
    cur: list[str] = []
    for line in lines[len(header):]:
        if line.startswith("insert into") and cur:
            statements.append("\n".join(cur))
            cur = []
        cur.append(line)
    if cur:
        statements.append("\n".join(cur).rstrip("\n"))
    parts: list[list[str]] = [[]]
    limit = a.max_kb * 1024
    for s in statements:
        size = sum(len(x.encode()) + 1 for x in parts[-1])
        if parts[-1] and size + len(s.encode()) > limit:
            parts.append([])
        parts[-1].append(s)
    stem, _ = os.path.splitext(a.src)
    for i, p in enumerate(parts, 1):
        out = f"{stem}-{i}.sql"
        with open(out, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(header + [f"-- Part {i} of {len(parts)}. Run the parts in order."] + p) + "\n")
        print(out, os.path.getsize(out))


if __name__ == "__main__":
    main()
