"""Task 2: recall PROXY (not a backtest) for revocations dated in 2025, using the current (Dec 2026) BMF.
Also: never-filed share by state from the e-Postcard file (latest filing per EIN only).
Georgia is used to check the proxy against the real Nov 2024 snapshot.
Usage: python -I national_recall.py <scratchpad root>"""
import sys
exec(open(__file__.replace("national_recall.py", "natlib.py"), encoding="utf-8").read())
root = sys.argv[1]
T0 = dt.date(2024, 11, 25)          # "Nov 2024", same date as the Georgia snapshot
Y0, Y1 = dt.date(2025, 1, 1), dt.date(2025, 12, 31)
rev = load_revocations(root)
bmf = load_national(root)

# EINs with a revocation dated in 2025; state from that revocation row
r25 = {}
for e, lst in rev.items():
    for (d, post, rein, st) in lst:
        if d and Y0 <= d <= Y1: r25[e] = (d, rein, st)
print("revocation rows parsed:", sum(len(v) for v in rev.values()), "| distinct EINs with a 2025 revocation date:", len(r25))
rein = sum(1 for e, (d, ri, st) in r25.items() if ri)
print("  of these with a reinstatement date filled in (col 12):", rein, pct(rein, len(r25)))

def classify(r, d):
    s = strikes(r, T0)
    if s is None: return "no period on record"
    p = r["TAX_PERIOD"]
    # period end later than the revocation date: the group filed after it was revoked; the Nov 2024 value is unknown
    pe = dt.date(int(p[:4]), int(p[4:]), 1)
    if pe >= dt.date(T0.year, T0.month, 1): return "period ends Nov 2024 or later (filed after; Nov 2024 value unknown)"
    return {0: "0 missing at Nov 2024", 1: "1 missing at Nov 2024", 2: "2 missing at Nov 2024 (rule A flag)", 3: "3+ missing at Nov 2024"}[s[0]]

inb = {e: v for e, v in r25.items() if e in bmf}
print(f"\nCOVERAGE: 2025-revoked EINs still in the Dec 2026 BMF: {len(inb)} of {len(r25)} ({pct(len(inb), len(r25))})")
ri_in = sum(1 for e, v in inb.items() if v[1]); ri_out = sum(1 for e, v in r25.items() if v[1] and e not in bmf)
print(f"  in BMF and reinstated: {ri_in} ({pct(ri_in, len(inb))}) | not in BMF and reinstated: {ri_out}")
c = collections.Counter(classify(bmf[e], v[0]) for e, v in inb.items())
print("  proxy classes for the in-BMF group, n =", len(inb))
for k, n in c.most_common(): print(f"    {k:70s} {n:6d} {pct(n, len(inb))}")
mf = {e: v for e, v in inb.items() if must_file(bmf[e])}
c2 = collections.Counter(classify(bmf[e], v[0]) for e, v in mf.items())
print("  same, must-file only, n =", len(mf))
for k, n in c2.most_common(): print(f"    {k:70s} {n:6d} {pct(n, len(mf))}")
nr = {e: v for e, v in inb.items() if not v[1]}
c3 = collections.Counter(classify(bmf[e], v[0]) for e, v in nr.items())
print("  same, no reinstatement date, n =", len(nr))
for k, n in c3.most_common(): print(f"    {k:70s} {n:6d} {pct(n, len(nr))}")

# ---- Georgia: compare proxy with the real Nov 2024 snapshot
snap = load_csv(os.path.join(root, "irs-data", "eo_ga_20241125124910.csv"))
ga = {e: v for e, v in r25.items() if v[2] == "GA"}
def real_class(e):
    r = snap.get(e)
    if r is None: return "not in Nov 2024 snapshot"
    s = strikes(r, T0)
    if s is None: return "no period on record"
    return {0: "0 missing", 1: "1 missing", 2: "2 missing (rule A flag)", 3: "3+ missing"}[s[0]]
realc = collections.Counter(real_class(e) for e in ga)
print(f"\nGEORGIA CHECK: 2025-dated GA revocations {len(ga)}; real Nov 2024 snapshot classes:")
for k, n in realc.most_common(): print(f"    {k:40s} {n:6d} {pct(n, len(ga))}")
gin = [e for e in ga if e in bmf]
print(f"  GA 2025 revoked still in current BMF: {len(gin)} ({pct(len(gin), len(ga))})")
agree = collections.Counter((classify(bmf[e], ga[e][0]), real_class(e)) for e in gin)
for k, n in agree.most_common(12): print("    proxy:", k[0], "| real:", k[1], "|", n)
gproxy_flag = sum(1 for e in gin if classify(bmf[e], ga[e][0]).startswith("2 missing"))
greal_flag_in = sum(1 for e in gin if real_class(e).startswith("2 missing"))
print(f"  in-BMF GA subset: proxy says rule A flag {gproxy_flag}, real snapshot says {greal_flag_in}, of {len(gin)}")

# ---- never filed by state: no e-Postcard at all
ep = {}
with open(os.path.join(root, "irs-data", "data-download-epostcard.txt"), encoding="utf-8", errors="replace") as f:
    for line in f:
        p = line.split("|", 3)
        if len(p) < 3: continue
        e = p[0].strip()
        if e in r25: ep[e] = p[1].strip()
nost = collections.Counter(); tot = collections.Counter(); after = collections.Counter()
for e, (d, ri, st) in r25.items():
    st = st or "(blank)"; tot[st] += 1
    if e not in ep: nost[st] += 1
    elif ep[e].isdigit() and int(ep[e]) >= d.year - 1: after[st] += 1
N = sum(tot.values()); NO = sum(nost.values()); AF = sum(after.values())
print(f"\nNEVER FILED (no e-Postcard at all): {NO} of {N} ({pct(NO, N)}). Latest e-Postcard tax year >= revocation year - 1 (filed late or after): {AF} ({pct(AF, N)})")
# a code-01 or PF filer never files an e-Postcard, so split by current BMF code where known
codes = collections.Counter()
for e in r25:
    r = bmf.get(e); k = ("not in BMF" if r is None else "BMF code " + r["FILING_REQ_CD"])
    codes[(k, e in ep)] += 1
print("  by current BMF filing code (has e-Postcard?):", sorted(codes.items()))
nbmf_no = sum(1 for e in r25 if e not in ep and (e not in bmf or not valid_period(bmf[e]["TAX_PERIOD"])))
print(f"  no e-Postcard AND (not in BMF or no BMF period): {nbmf_no} ({pct(nbmf_no, N)})")
print("By state: state | 2025 revocations | no e-Postcard at all | share")
for st, n in sorted(tot.items(), key=lambda x: -x[1]):
    print(f"  {st:8s} {n:6d} {nost[st]:6d} {pct(nost[st], n)}")
