"""Sample rows for the /proof "Try it yourself" table: 20 flagged Georgia groups per test snapshot,
each with its predicted last day and what really happened. Names are left out; EINs are public.

Usage: python -I pipeline/eval/proof_samples.py <irs-data-dir> content/proof-samples.json
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import rules  # noqa: E402

MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
TESTS = [
    ("November 2024", "eo_ga_20241125124910.csv", dt.date(2024, 11, 25), dt.date(2025, 11, 15), "eo_ga_20251116175537.csv"),
    ("November 2025", "eo_ga_20251116175537.csv", dt.date(2025, 11, 16), dt.date(2026, 10, 15), "eo_ga.csv"),
]


def pdate(s: str):
    a = s.strip().split("-")
    try:
        return dt.date(int(a[2]), MON[a[1].upper()], int(a[0]))
    except (IndexError, KeyError, ValueError):
        return None


def load(fn):
    with open(fn, encoding="utf-8", errors="replace") as f:
        return {r["EIN"]: r for r in csv.DictReader(f)}


def main():
    data, out = sys.argv[1], sys.argv[2]
    rev: dict[str, list] = {}
    with open(os.path.join(data, "data-download-revocation.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) > 10 and p[0].strip().isdigit():
                d = pdate(p[9])
                if d:
                    rev.setdefault(p[0].strip(), []).append(d)
    result = []
    for label, snap_fn, T, end, later_fn in TESTS:
        snap, later = load(os.path.join(data, snap_fn)), load(os.path.join(data, later_fn))
        rows = []
        for e, r in snap.items():
            if not rules.must_file(r["FILING_REQ_CD"], r["PF_FILING_REQ_CD"]):
                continue
            p = rules.valid_period(r["TAX_PERIOD"])
            if p is None:
                continue
            dues = [rules.due_after_period(p, k) for k in (1, 2, 3)]
            if sum(d <= T for d in dues) != 2 or dues[2] > end:
                continue
            hit = [d for d in rev.get(e, []) if T < d <= end]
            if hit:
                outcome = "Cancelled on the predicted day" if hit[0] == dues[2] else "Cancelled on another day"
            else:
                r2 = later.get(e)
                p2 = rules.valid_period(r2["TAX_PERIOD"]) if r2 else None
                outcome = "Filed in time" if p2 and p2 > p else ("Left the IRS file" if r2 is None else "Still listed, no new form")
            rows.append({"ein": int(e), "latest": p, "last_day": dues[2].isoformat(), "outcome": outcome})
        rows.sort(key=lambda x: x["ein"])
        pick = random.Random(20261213).sample(rows, 20)
        pick.sort(key=lambda x: x["last_day"])
        result.append({"snapshot": label, "as_of": T.isoformat(), "window_end": end.isoformat(), "flagged": len(rows), "rows": pick})
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(result, f, indent=1)
    for t in result:
        print(t["snapshot"], t["flagged"], [x["outcome"] for x in t["rows"]].count("Filed in time"), "filed in sample")


if __name__ == "__main__":
    main()
