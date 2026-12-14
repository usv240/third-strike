import sys, collections, datetime as dt
sys.argv = [sys.argv[0], sys.argv[1]]
exec(open(__file__.replace("baseline.py", "backtest.py"), encoding="utf-8").read().split("s25 = load(")[0])
snap = load(d + "/eo_ga_20241125124910.csv"); later = load(d + "/eo_ga_20251116175537.csv")
T = dt.date(2024, 11, 25); c = collections.defaultdict(collections.Counter)
for e, r in snap.items():
    if not must_file(r): continue
    s = strikes(r, T)
    if s is None or s[0] != 2: continue
    d3 = s[1][2]
    if d3 not in (dt.date(2024,12,15), dt.date(2025,1,15), dt.date(2025,2,15)): continue
    if any(x[0] and T < x[0] <= dt.date(2025,11,15) for x in rev.get(e, [])): o = "cancelled"
    else:
        r2 = later.get(e)
        o = "filed" if (r2 and valid_period(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > r["TAX_PERIOD"]) else "other"
    c[str(d3)][o] += 1
for k in sorted(c): n = sum(c[k].values()); print(k, dict(c[k]), f"filed {c[k]['filed']/n:.0%} of {n}")
tot = c["2025-01-15"] + c["2025-02-15"]; n = sum(tot.values()); print("Jan+Feb 2025 baseline:", dict(tot), f"filed {tot['filed']/n:.0%} of {n}")
gid = [r for r in now.values() if r["GROUP"] == "1595"]
print("group 1595 sample names:", [r["NAME"] for r in gid[:6]])
