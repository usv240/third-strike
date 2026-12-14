"""Which facts known on the snapshot date predict that a flagged Georgia group files in time?
Uses only master-file fields from the snapshot itself (no later data). Train on Nov 2024, check on Nov 2025."""
import sys, re, collections, datetime as dt
sys.argv = [sys.argv[0], sys.argv[1]]
exec(open(__file__.replace("factlift.py", "backtest.py"), encoding="utf-8").read().split("s25 = load(")[0])
def norm(n): return " ".join(re.sub(r"[^A-Z0-9 ]", " ", n.upper()).split()[:3])
def facts(r, snap_by_key, T):
    f = {}
    f["group_exemption"] = r["GROUP"].strip() not in ("", "0", "0000")
    f["files_990N (code 02)"] = r["FILING_REQ_CD"] == "02"
    f["files_990_or_EZ (code 01)"] = r["FILING_REQ_CD"] == "01"
    ru = r["RULING"]
    f["recognised within 5 years"] = valid_period(ru) and T.year - int(ru[:4]) <= 5
    f["recognised 20+ years ago"] = valid_period(ru) and T.year - int(ru[:4]) >= 20
    f["income code above 0"] = r["INCOME_CD"].strip() not in ("", "0")
    f["assets over $25k"] = r["ASSET_AMT"].strip().isdigit() and int(r["ASSET_AMT"]) > 25000
    nt = r["NTEE_CD"][:1]
    f["NTEE B (education, PTAs)"] = nt == "B"
    f["NTEE N (sports, recreation)"] = nt == "N"
    f["NTEE X (religion)"] = nt == "X"
    k = (norm(r["NAME"]), r["CITY"])
    f["similar name in same city filed recently"] = any(e2 != r["EIN"] and valid_period(p2) and int(p2[:4]) >= T.year - 1 for e2, p2 in snap_by_key.get(k, []))
    return f
def run(fn, T, end, later):
    snap = load(fn)
    by = collections.defaultdict(list)
    for e, r in snap.items(): by[(norm(r["NAME"]), r["CITY"])].append((e, r["TAX_PERIOD"]))
    agg = collections.defaultdict(lambda: [0, 0, 0]); base = [0, 0, 0]; anyf = {True: [0,0,0], False: [0,0,0]}
    for e, r in snap.items():
        if not must_file(r): continue
        s = strikes(r, T)
        if s is None or s[0] != 2 or s[1][2] > end: continue
        if any(x[0] and T < x[0] <= end for x in rev.get(e, [])): o = 1
        else:
            r2 = later.get(e)
            o = 0 if (r2 is not None and valid_period(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > r["TAX_PERIOD"]) else 2
        base[o] += 1
        fs = facts(r, by, T)
        for k, v in fs.items():
            if v: agg[k][o] += 1
        mist = fs["group_exemption"] or fs["similar name in same city filed recently"] or fs["files_990_or_EZ (code 01)"]
        anyf[mist][o] += 1
    n = sum(base)
    print(f"\n{T}: flagged {n}; filed in time {base[0]/n:.0%}; cancelled {base[1]/n:.0%}")
    out = {}
    for k, (fi, ca, ot) in sorted(agg.items(), key=lambda x: -x[1][0] / max(1, sum(x[1]))):
        m = fi + ca + ot
        out[k] = (m, fi / m, ca / m)
        print(f"  {k:45s} n={m:5d}  filed {fi/m:5.0%}  cancelled {ca/m:5.0%}")
    for v in (True, False):
        fi, ca, ot = anyf[v]; m = fi + ca + ot
        print(f"  any possible-mistake fact = {v}: n={m}, filed {fi/m:.0%}, cancelled {ca/m:.0%}")
    return out
s25 = load(d + "/eo_ga_20251116175537.csv")
a = run(d + "/eo_ga_20241125124910.csv", dt.date(2024,11,25), dt.date(2025,11,15), s25)
b = run(d + "/eo_ga_20251116175537.csv", dt.date(2025,11,16), dt.date(2026,10,15), now)
