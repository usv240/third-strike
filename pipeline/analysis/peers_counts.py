"""'Groups like yours': filed-in-time rate of flagged Georgia groups by segment, both tests (snapshot fields only)."""
import sys, collections, datetime as dt
sys.argv = [sys.argv[0], sys.argv[1]]
exec(open(__file__.replace("peers_counts.py", "backtest.py"), encoding="utf-8").read().split("s25 = load(")[0])
def seg(r, T):
    form = "990 or 990-EZ" if r["FILING_REQ_CD"] == "01" else "e-Postcard"
    ru = r["RULING"]; new = valid_period(ru) and T.year - int(ru[:4]) <= 5
    return f"{form}, {'recognised in the last 5 years' if new else 'older group'}"
def run(fn, T, end, later):
    snap = load(fn); c = collections.defaultdict(collections.Counter)
    for e, r in snap.items():
        if not must_file(r): continue
        s = strikes(r, T)
        if s is None or s[0] != 2 or s[1][2] > end: continue
        if any(x[0] and T < x[0] <= end for x in rev.get(e, [])): o = "cancelled"
        else:
            r2 = later.get(e); o = "filed" if (r2 and valid_period(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > r["TAX_PERIOD"]) else "other"
        c[seg(r, T)][o] += 1
    for k in sorted(c):
        n = sum(c[k].values()); print(f"{T} {k:45s} n={n:5d} filed={c[k]['filed']} {c[k]['filed']/n:4.0%} cancelled {c[k]['cancelled']/n:4.0%}")
s25 = load(d + "/eo_ga_20251116175537.csv")
run(d + "/eo_ga_20241125124910.csv", dt.date(2024,11,25), dt.date(2025,11,15), s25)
run(d + "/eo_ga_20251116175537.csv", dt.date(2025,11,16), dt.date(2026,10,15), now)
