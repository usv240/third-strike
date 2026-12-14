"""Task 4: do the two-missing-year groups sit in lower-income ZIP areas?
ZIP[:5] joined to ACS 2019-2023 ZCTA median household income (ZIP is treated as the ZCTA; PO-box ZIPs have no ZCTA).
Income fifths: ZCTAs ranked by income, cut so each fifth holds about 20% of all must-file groups (with a matched ZCTA).
Usage: python -I reach_income.py <scratchpad root>"""
import sys, math
exec(open(__file__.replace("reach_income.py", "natlib.py"), encoding="utf-8").read())
root = sys.argv[1]
T = dt.date(2026, 12, 13)
inc = {}
with open(os.path.join(root, "dl-census", "acsdt5y2023-b19013.dat"), encoding="utf-8", errors="replace") as f:
    for line in f:
        p = line.rstrip("\n").split("|")
        if p[0].startswith("860Z200US") and len(p) > 1:
            v = p[1].replace(",", "").rstrip("+-")
            if v.isdigit() and int(v) > 0: inc[p[0][9:14]] = int(v)
print("ZCTAs with an income value:", len(inc))
bmf = load_national(root)
groups = []   # (zcta, state, missing-class)
nozip = collections.Counter(); tot = collections.Counter()
for e, r in bmf.items():
    if not must_file(r): continue
    s = strikes(r, T); cls = "none" if s is None else s[0]
    z = r["ZIP"][:5]; st = r["STATE"].strip()
    tot[cls == 2] += 1
    if z in inc: groups.append((z, st, cls))
    else: nozip[cls == 2] += 1
print(f"must-file groups {sum(tot.values())}; matched to a ZCTA with income {len(groups)}; unmatched: 2-missing {nozip[True]} of {tot[True]}, others {nozip[False]} of {tot[False]}")

def fifths(gs, label):
    w = collections.Counter(z for z, _, _ in gs)
    order = sorted(w, key=lambda z: inc[z])
    W = sum(w.values()); cum = 0; q = {}
    for z in order:
        q[z] = min(4, int(5 * cum / W)); cum += w[z]
    allq = collections.Counter(q[z] for z, _, _ in gs)
    twoq = collections.Counter(q[z] for z, _, c in gs if c == 2)
    n2 = sum(twoq.values())
    cut = max(inc[z] for z in order if q[z] == 0)
    print(f"\n{label}: must-file groups with income {W}; 2-missing {n2}; bottom fifth = ZCTA median income up to ${cut:,}")
    print("  fifth | all must-file share | 2-missing share | ratio")
    for i in range(5):
        a = allq[i] / W; b = twoq[i] / n2
        print(f"   Q{i+1}   {allq[i]:7d} {a:6.1%}   {twoq[i]:6d} {b:6.1%}   {b / a:5.2f}")
    p = allq[0] / W; b = twoq[0] / n2; se = math.sqrt(p * (1 - p) / n2)
    print(f"  bottom fifth: observed {b:.1%} vs expected {p:.1%}; z = {(b - p) / se:.1f}; 95% range of a random draw {p - 1.96 * se:.1%} to {p + 1.96 * se:.1%}")
    # median income of the ZCTA, group-weighted
    def med(xs): xs = sorted(xs); return xs[len(xs) // 2]
    print(f"  median ZCTA income: all must-file ${med([inc[z] for z, _, _ in gs]):,}; 2-missing ${med([inc[z] for z, _, c in gs if c == 2]):,}; "
          f"0-missing ${med([inc[z] for z, _, c in gs if c == 0]):,}; no filing on record ${med([inc[z] for z, _, c in gs if c == 'none']):,}")

fifths(groups, "NATIONAL (ZCTAs ranked nationally)")
ga = [g for g in groups if g[1] == "GA"]
fifths(ga, "GEORGIA (Georgia ZCTAs ranked within Georgia, weighted by Georgia must-file groups)")
