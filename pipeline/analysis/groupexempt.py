"""Nov 2024 backtest outcome of flagged (two-missing-year) Georgia groups, split by group exemption."""
import sys, collections, datetime as dt
sys.argv = [sys.argv[0], sys.argv[1]]
src = open(__file__.replace("groupexempt.py", "backtest.py"), encoding="utf-8").read().split("s25 = load(")[0]
exec(src)
def split(fn, T, end, later):
    snap = load(fn)
    res = {True: collections.Counter(), False: collections.Counter()}
    for ein, r in snap.items():
        if not must_file(r): continue
        s = strikes(r, T)
        if s is None or s[0] != 2: continue
        d3 = s[1][2]
        if d3 > end: continue
        g = r["GROUP"].strip() not in ("", "0", "0000")
        if any(x[0] and T < x[0] <= end for x in rev.get(ein, [])): res[g]["revoked"] += 1
        else:
            r2 = later.get(ein)
            if r2 is not None and valid_period(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > r["TAX_PERIOD"]: res[g]["filed"] += 1
            else: res[g]["other"] += 1
    for g in (True, False):
        c = res[g]; n = sum(c.values())
        print(f"{T} group exemption={g}: flagged {n}, revoked {c['revoked']} ({c['revoked']/n:.0%}), filed in time {c['filed']} ({c['filed']/n:.0%})")
s25 = load(d + "/eo_ga_20251116175537.csv")
split(d + "/eo_ga_20241125124910.csv", dt.date(2024,11,25), dt.date(2025,11,15), s25)
split(d + "/eo_ga_20251116175537.csv", dt.date(2025,11,16), dt.date(2026,10,15), now)
