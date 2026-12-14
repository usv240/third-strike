"""Task 1: rule A on the national BMF (Dec 2026) at 2026-12-13.
Usage: python -I national_today.py <scratchpad root>"""
import sys
exec(open(__file__.replace("national_today.py", "natlib.py"), encoding="utf-8").read())
root = sys.argv[1]
T = dt.date(2026, 12, 13)
bmf = load_national(root)
print("BMF rows (unique EIN):", len(bmf))

buckets = collections.Counter(); two = []; by_state = collections.defaultdict(collections.Counter)
for e, r in bmf.items():
    if not must_file(r): continue
    st = r["STATE"].strip() or "(blank)"
    s = strikes(r, T)
    if s is None: k = "no filing on record"
    else:
        k = {0: "0 missing", 1: "1 missing", 2: "2 missing", 3: "3+ missing"}[s[0]]
        if s[0] == 2: two.append((s[1][2], r))
    buckets[k] += 1; by_state[st][k] += 1; by_state[st]["must"] += 1
mf = sum(buckets.values())
print(f"\nmust-file groups: {mf}")
for k in ("0 missing", "1 missing", "2 missing", "3+ missing", "no filing on record"):
    print(f"  {k:22s} {buckets[k]:8d}  {pct(buckets[k], mf)}")

print("\nTop revocation dates (third due date) for the 2-missing groups, n =", len(two))
dc = collections.Counter(d for d, _ in two)
for d, c in sorted(dc.items(), key=lambda x: -x[1])[:10]: print(f"  {d}  {c:7d}  {pct(c, len(two))}")
print("  dates before 2027-06-01:", sum(c for d, c in dc.items() if d < dt.date(2027, 6, 1)))

print("\n2-missing by filing code:", collections.Counter(r["FILING_REQ_CD"] for _, r in two).most_common())

def kwhit(r): return bool(KW_RE.search(r["NAME"].upper()))
kwc = collections.Counter()
for _, r in two:
    for m in set(x.group(1) for x in KW_RE.finditer(r["NAME"].upper())):
        kwc[m.rstrip("S") if m in ("BOOSTERS", "ATHLETICS") else m] += 1
nkw = sum(1 for _, r in two if kwhit(r))
mkw = sum(1 for r in bmf.values() if must_file(r) and kwhit(r))
print(f"\nSchool/youth names among 2-missing: {nkw} of {len(two)} ({pct(nkw, len(two))}); among all must-file: {mkw} of {mf} ({pct(mkw, mf)})")
print("  keyword counts (a name can hit more than one):", kwc.most_common())

st2 = collections.Counter(r["STATE"].strip() or "(blank)" for _, r in two)
stk = collections.Counter(r["STATE"].strip() or "(blank)" for _, r in two if kwhit(r))
print("\nBy state: state | must-file | 2-missing | 2-missing per 1,000 must-file | school/youth among 2-missing")
for st, c in sorted(st2.items(), key=lambda x: -x[1]):
    m = by_state[st]["must"]
    print(f"  {st:8s} {m:7d} {c:6d} {1000 * c / m:6.1f}  {stk[st]:5d} ({pct(stk[st], c)})")
ga = by_state["GA"]
print("\nGeorgia check:", dict(ga))
