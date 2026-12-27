"""The back-test of backtest_ab.py and baseline_naive.py, for school parent groups and booster clubs alone.

  python -I pipeline/analysis/backtest_school.py <irs-data dir>

A school group is what the district page counts as one (lib/district-sql.ts): the IRS code for parent-teacher groups
(NTEE B94), or the name test below. A group cancelled in the window counts as a school group when its row in the older
master file passes that test, or when a name on its revocation record does, so groups absent from the older file count too.
"""
from __future__ import annotations

import collections
import datetime as dt
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest_ab import due_of, load, must_file, pdate, rule_b_due, valid  # noqa: E402
from baseline_naive import month_end  # noqa: E402

SCHOOL = re.compile(
    r"\bPTA\b|\bPTO\b|\bPTSA\b|parent.teacher|booster|band parents|athletic (association|club)|school foundation"
    r"|education foundation|project graduation|grad night", re.I)


def is_school(row) -> bool:
    return row["NTEE_CD"].startswith("B94") or bool(SCHOOL.search(row["NAME"]) or SCHOOL.search(row["SORT_NAME"]))


def main() -> None:
    d = sys.argv[1]
    rev = collections.defaultdict(list)
    with open(d + "/data-download-revocation.txt", encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) >= 11 and p[0].strip().isdigit():
                rev[p[0].strip()].append((pdate(p[9]), p[5], bool(SCHOOL.search(p[1]) or SCHOOL.search(p[2]))))
    tests = (
        ("November 2024", "eo_ga_20241125124910.csv", dt.date(2024, 11, 25), dt.date(2025, 11, 15), "eo_ga_20251116175537.csv"),
        ("November 2025", "eo_ga_20251116175537.csv", dt.date(2025, 11, 16), dt.date(2026, 10, 15), "eo_ga.csv"),
    )
    for label, fn, T, end, after in tests:
        snap, later = load(f"{d}/{fn}"), load(f"{d}/{after}")
        site_a, site_b, usual = set(), set(), set()
        for ein, r in snap.items():
            if not must_file(r) or not is_school(r):
                continue
            p = r["TAX_PERIOD"]
            if valid(p):
                y, m = int(p[:4]), int(p[4:])
                ds = [due_of(y + k, m) for k in (1, 2, 3)]
                if sum(x <= T for x in ds) == 2 and ds[2] <= end:
                    site_a.add(ein)
                if T < month_end(y + 3, m) <= end:
                    usual.add(ein)
            else:
                x = rule_b_due(r)
                if x and T < x <= end:
                    site_b.add(ein)
        site = site_a | site_b
        in_window = {e: [x for x in lst if x[0] and T < x[0] <= end] for e, lst in rev.items()}
        in_window = {e: lst for e, lst in in_window.items() if lst}
        cancelled = [e for e, lst in in_window.items() for x in lst
                     if x[1] == "GA" and (x[2] or (e in snap and is_school(snap[e])))]
        n = len(cancelled)
        caught, plain = sum(e in site for e in cancelled), sum(e in usual for e in cancelled)
        came = sum(e in in_window for e in site)
        filed = sum(1 for e in site_a if e not in in_window and e in later and valid(later[e]["TAX_PERIOD"])
                    and later[e]["TAX_PERIOD"] > snap[e]["TAX_PERIOD"])
        print(f"\n{label} (window to {end}): {sum(map(is_school, snap.values()))} school groups in the file, {n} cancelled")
        print(f"  on the list first   {caught} of {n} ({100 * caught / n:.0f}%)")
        print(f"  the usual rule      {plain} of {n} ({100 * plain / n:.0f}%)")
        print(f"  listed, then cancelled {came} of {len(site)} ({100 * came / len(site):.0f}%)")
        print(f"  listed, had filed before, then filed in time {filed} of {len(site_a)} ({100 * filed / max(1, len(site_a)):.0f}%)")
        print(f"  cancelled and absent from the older file {sum(e not in snap for e in cancelled)}")


if __name__ == "__main__":
    main()
