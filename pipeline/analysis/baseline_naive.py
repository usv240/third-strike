"""Baselines for the /proof figures: what simpler rules would have caught on the same replay.

  python -I pipeline/analysis/baseline_naive.py <irs-data dir>

Same snapshots, windows and revocation list as backtest_ab.py. For each rule it prints how many of the Georgia groups
cancelled in the window it flagged in advance, how many groups it flagged, and how often its predicted day was the
day the IRS cancelled.

  site       rules A and B together, as on the site (the published figures).
  rule A     the site's rule A alone: groups that have filed before. Shows what rule B adds for never-filed groups.
  naive      "three years without a filing", as the rule is usually stated: a group that has filed before is cancelled
             three years after the end of the last tax year it filed for. Never-filed groups are not flagged.
  naive+5    the same, plus the five months the yearly due date adds, but without the 15th-day rule.
"""
from __future__ import annotations

import calendar
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest_ab import due_of, load, must_file, rule_b_due, valid  # noqa: E402
import backtest_ab  # noqa: E402


def month_end(y: int, m: int) -> dt.date:
    return dt.date(y, m, calendar.monthrange(y, m)[1])


def add_months(y: int, m: int, n: int) -> tuple[int, int]:
    k = y * 12 + (m - 1) + n
    return k // 12, k % 12 + 1


def main() -> None:
    d = sys.argv[1]
    import collections
    rev = collections.defaultdict(list)
    with open(d + "/data-download-revocation.txt", encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 11 or not p[0].strip().isdigit():
                continue
            rev[p[0].strip()].append((backtest_ab.pdate(p[9]), p[5]))
    tests = (
        ("November 2024", "eo_ga_20241125124910.csv", dt.date(2024, 11, 25), dt.date(2025, 11, 15)),
        ("November 2025", "eo_ga_20251116175537.csv", dt.date(2025, 11, 16), dt.date(2026, 10, 15)),
    )
    for label, fn, T, end in tests:
        snap = load(d + "/" + fn)
        rules: dict[str, dict[str, dt.date]] = {"site": {}, "rule A": {}, "naive": {}, "naive+5": {}}
        for ein, r in snap.items():
            if not must_file(r):
                continue
            p = r["TAX_PERIOD"]
            if valid(p):
                y, m = int(p[:4]), int(p[4:])
                ds = [due_of(y + k, m) for k in (1, 2, 3)]
                if sum(1 for x in ds if x <= T) == 2 and ds[2] <= end:
                    rules["site"][ein] = rules["rule A"][ein] = ds[2]
                naive = month_end(y + 3, m)
                if T < naive <= end:
                    rules["naive"][ein] = naive
                y5, m5 = add_months(y + 3, m, 5)
                plus5 = month_end(y5, m5)
                if T < plus5 <= end:
                    rules["naive+5"][ein] = plus5
            else:
                x = rule_b_due(r)
                if x and T < x <= end:
                    rules["site"][ein] = x
        cancelled = {ein: [w for w, st in lst if st == "GA" and w and T < w <= end] for ein, lst in rev.items()}
        cancelled = {e: w for e, w in cancelled.items() if w}
        total = sum(len(w) for w in cancelled.values())
        print(f"\n{label} (window to {end}): {total} Georgia cancellations")
        for name, flags in rules.items():
            caught = sum(len(w) for e, w in cancelled.items() if e in flags)
            hit = [e for e in flags if e in cancelled]
            exact = sum(1 for e in hit if flags[e] in cancelled[e])
            gaps = sorted((min(cancelled[e]) - flags[e]).days for e in hit)
            med = gaps[len(gaps) // 2] if gaps else 0
            print(f"  {name:8s} flagged={len(flags):5d} caught={caught:5d} ({100 * caught / total:4.1f}%)"
                  f"  exact day {exact} of {len(hit)} ({100 * exact / max(1, len(hit)):5.1f}%)"
                  f"  median days from its day to the real one {med:+d}")


if __name__ == "__main__":
    main()
