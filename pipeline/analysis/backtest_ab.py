"""The combined back-test behind the /proof headline figures: rule A and rule B together.

  python -I pipeline/analysis/backtest_ab.py <irs-data dir>

Rule A (groups that have filed before): two of the three due dates after the latest
form on file have passed, so the third is the predicted last day. Same as backtest.py,
counting only groups whose predicted last day falls inside the test window.
Rule B (groups that have never filed): the third due date after the IRS ruling month,
counting the first tax year from the ruling month (newgroups.py, variant back=0).

Prints, for each snapshot, the fields of STATS.backtest in content/stats.ts:
revoked, caught, flaggedA, revokedA, onDateA, filedA, flaggedB, revokedB, onDateB.

Two counts that look alike differ on purpose:
- caught counts Georgia revocation records in the window whose EIN was flagged.
- revokedA + revokedB counts flagged groups revoked in the window, whatever state
  the revocation record lists. A Georgia-file group whose revocation record names
  another state counts in the second and not the first.
"""
from __future__ import annotations

import collections
import csv
import datetime as dt
import sys

MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}


def pdate(s: str):
    s = s.strip()
    if not s:
        return None
    a = s.split("-")
    return dt.date(int(a[2]), MON[a[1]], int(a[0]))


def due_of(y: int, m: int) -> dt.date:
    m += 5
    if m > 12:
        y, m = y + 1, m - 12
    return dt.date(y, m, 15)


def load(fn: str) -> dict:
    with open(fn, encoding="utf-8", errors="replace") as f:
        return {r["EIN"]: r for r in csv.DictReader(f)}


def must_file(r) -> bool:
    return r["FILING_REQ_CD"] in ("01", "02") or r["PF_FILING_REQ_CD"] not in ("0", "00", "")


def valid(p: str) -> bool:
    return len(p) == 6 and p.isdigit() and 1990 <= int(p[:4]) <= 2027 and 1 <= int(p[4:]) <= 12


def rule_b_due(r):
    ru, ap = r["RULING"], r["ACCT_PD"]
    if not valid(ru) or not ap.isdigit() or not 1 <= int(ap) <= 12:
        return None
    y, m, a = int(ru[:4]), int(ru[4:]), int(ap)
    fy = y if a >= m else y + 1
    return due_of(fy + 2, a)


def main() -> None:
    d = sys.argv[1]
    rev = collections.defaultdict(list)  # ein -> [(revoked_on, state)]
    with open(d + "/data-download-revocation.txt", encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 11 or not p[0].strip().isdigit():
                continue
            rev[p[0].strip()].append((pdate(p[9]), p[5]))
    now = load(d + "/eo_ga.csv")
    s25 = load(d + "/eo_ga_20251116175537.csv")
    tests = (
        ("November 2024", "eo_ga_20241125124910.csv", dt.date(2024, 11, 25), dt.date(2025, 11, 15), s25),
        ("November 2025", "eo_ga_20251116175537.csv", dt.date(2025, 11, 16), dt.date(2026, 10, 15), now),
    )
    for label, fn, T, end, later in tests:
        snap = load(d + "/" + fn)
        flag_a, flag_b = {}, {}
        for ein, r in snap.items():
            if not must_file(r):
                continue
            p = r["TAX_PERIOD"]
            if valid(p):
                ds = [due_of(int(p[:4]) + k, int(p[4:])) for k in (1, 2, 3)]
                if sum(1 for x in ds if x <= T) == 2 and ds[2] <= end:
                    flag_a[ein] = ds[2]  # last day inside the test window
            else:
                x = rule_b_due(r)
                if x and T < x <= end:
                    flag_b[ein] = x

        def outcome(flags, check_filed):
            revoked = on_date = filed = 0
            for ein, d3 in flags.items():
                if d3 > end:
                    continue
                hit = [x for x in rev.get(ein, []) if x[0] and T < x[0] <= end]
                if hit:
                    revoked += 1
                    on_date += hit[0][0] == d3
                elif check_filed:
                    r2 = later.get(ein)
                    if r2 is not None and valid(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > snap[ein]["TAX_PERIOD"]:
                        filed += 1
            return revoked, on_date, filed

        ra, oa, fa = outcome(flag_a, True)
        rb, ob, _ = outcome(flag_b, False)
        total = caught = 0
        for ein, lst in rev.items():
            for when, state in lst:
                if state == "GA" and when and T < when <= end:
                    total += 1
                    caught += ein in flag_a or ein in flag_b
        print(f"\n{label} (window to {end})")
        print(f"  revoked={total} caught={caught}  ({100 * caught / total:.0f}% flagged in advance)")
        print(f"  flaggedA={len(flag_a)} revokedA={ra} onDateA={oa} filedA={fa}")
        print(f"  flaggedB={len(flag_b)} revokedB={rb} onDateB={ob}")
        print(f"  revokedA + revokedB = {ra + rb} (any state on the revocation record; see the note at the top)")


if __name__ == "__main__":
    main()
