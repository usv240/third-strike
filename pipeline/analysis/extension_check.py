"""Task 3: Form 8868 extension check on the Georgia snapshots.
Flagged = two missing years at the snapshot date (rule A). Same windows as backtest.py.
Usage: python -I extension_check.py <scratchpad root>"""
import sys
exec(open(__file__.replace("extension_check.py", "natlib.py"), encoding="utf-8").read())
root = sys.argv[1]
d = os.path.join(root, "irs-data")
rev = load_revocations(root)
s24 = load_csv(os.path.join(d, "eo_ga_20241125124910.csv"))
s25 = load_csv(os.path.join(d, "eo_ga_20251116175537.csv"))
now = load_csv(os.path.join(d, "eo_ga.csv"))
tests = (("Nov 2024", s24, dt.date(2024, 11, 25), dt.date(2025, 11, 15), s25),
         ("Nov 2025", s25, dt.date(2025, 11, 16), dt.date(2026, 10, 15), now))

def filed(r, later):
    r2 = later.get(r["EIN"])
    return r2 is not None and valid_period(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > r["TAX_PERIOD"]

for name, snap, T, end, later in tests:
    print(f"\n===== {name} test: snapshot {T}, window to {end}")
    for code in ("01", "02"):
        fl = []
        for e, r in snap.items():
            if not must_file(r) or r["FILING_REQ_CD"] != code: continue
            s = strikes(r, T)
            if s and s[0] == 2: fl.append((r, s[1][2]))
        inw = [(r, d3) for r, d3 in fl if d3 <= end]
        out = collections.Counter(); both = 0
        for r, d3 in inw:
            rv = any(x[0] and T < x[0] <= end for x in rev.get(r["EIN"], []))
            fd = filed(r, later)
            if rv and fd: both += 1
            out["revoked in window" if rv else ("filed (newer period in later file)" if fd else "neither")] += 1
        print(f" code {code}: flagged {len(fl)}; third due date inside window {len(inw)}")
        for k in ("revoked in window", "filed (newer period in later file)", "neither"):
            print(f"    {k:40s} {out[k]:5d} {pct(out[k], len(inw))}")
        print(f"    (revoked and also a newer period: {both})")
        if code == "01":
            nei = [r for r, d3 in inw if not any(x[0] and T < x[0] <= end for x in rev.get(r["EIN"], [])) and not filed(r, later)]
            gone = sum(1 for r in nei if r["EIN"] not in later)
            late_rev = sum(1 for r in nei if any(x[0] and x[0] > end for x in rev.get(r["EIN"], [])))
            print(f"    'neither' detail: gone from later file {gone}; revoked with a date after the window {late_rev}")
        # revocation date vs predicted third due date, any revocation dated after the snapshot (no end cut-off)
        diff = collections.Counter(); months = collections.Counter(); n = 0
        for r, d3 in fl:
            rv = sorted(x[0] for x in rev.get(r["EIN"], []) if x[0] and x[0] > T)
            if not rv: continue
            n += 1; rd = rv[0]
            k = "equal" if rd == d3 else ("later" if rd > d3 else "earlier")
            diff[k] += 1
            if k != "equal": months[(rd.year - d3.year) * 12 + rd.month - d3.month] += 1
        print(f"    revoked after snapshot (any date), n={n}: " + ", ".join(f"{k} {diff[k]} ({pct(diff[k], n)})" for k in ("equal", "later", "earlier")))
        if months: print("      month offsets when not equal:", sorted(months.items()))
        # posting lag: list posting date (col 11) minus revocation date (col 10). An extension could delay the posting
        # even when the stamped revocation date stays the original due date.
        lags = []
        for r, d3 in fl:
            rv = sorted((x[0], x[1]) for x in rev.get(r["EIN"], []) if x[0] and x[0] > T and x[1])
            if rv: lags.append((rv[0][1] - rv[0][0]).days)
        if lags:
            lags.sort(); q = lambda f: lags[min(len(lags) - 1, int(f * len(lags)))]
            over = sum(1 for x in lags if x > 183)
            print(f"    posting lag days (posting date minus revocation date), n={len(lags)}: p25 {q(.25)}, median {q(.5)}, p75 {q(.75)}, max {lags[-1]}; over 183 days {over} ({pct(over, len(lags))})")
            print("      lags over 183 days:", [x for x in lags if x > 183])
