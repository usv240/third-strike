import csv, sys, collections, datetime as dt
d = sys.argv[1]
MON = {m:i+1 for i,m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
def pdate(s):
    s = s.strip()
    if not s: return None
    a = s.split("-"); return dt.date(int(a[2]), MON[a[1]], int(a[0]))
def due_of(y, m):
    m += 5
    if m > 12: y, m = y + 1, m - 12
    return dt.date(y, m, 15)
def load(fn):
    with open(fn, encoding="utf-8", errors="replace") as f:
        return {r["EIN"]: r for r in csv.DictReader(f)}
def must_file(r):
    return r["FILING_REQ_CD"] in ("01", "02") or r["PF_FILING_REQ_CD"] not in ("0", "00", "")
def valid(p): return len(p) == 6 and p.isdigit() and 1990 <= int(p[:4]) <= 2027 and 1 <= int(p[4:]) <= 12
rev = collections.defaultdict(list)
with open(d + "/data-download-revocation.txt", encoding="utf-8", errors="replace") as f:
    for line in f:
        p = line.rstrip("\n").split("|")
        if len(p) < 11 or not p[0].strip().isdigit(): continue
        rev[p[0].strip()].append(pdate(p[9]))
def third_due(r, back):
    """never-filed group: first period ends at first ACCT_PD month on/after (ruling month minus `back` years)."""
    ru = r["RULING"]; ap = r["ACCT_PD"]
    if not valid(ru) or not ap.isdigit() or not 1 <= int(ap) <= 12: return None
    y, m, a = int(ru[:4]) - back, int(ru[4:]), int(ap)
    fy = y if a >= m else y + 1
    return due_of(fy + 2, a)
for fn, T, end in (("eo_ga_20241125124910.csv", dt.date(2024,11,25), dt.date(2025,11,15)), ("eo_ga_20251116175537.csv", dt.date(2025,11,16), dt.date(2026,10,15))):
    snap = load(d + "/" + fn)
    nev = {e: r for e, r in snap.items() if must_file(r) and not valid(r["TAX_PERIOD"])}
    revd = {e: [x for x in rev.get(e, []) if x and T < x <= end] for e in nev}
    revd = {e: v[0] for e, v in revd.items() if v}
    print(f"\nsnapshot {T}: never-filed groups {len(nev)}, of which revoked in window {len(revd)}")
    age = collections.Counter()
    for e, rd in revd.items():
        ru = nev[e]["RULING"]
        if valid(ru): age[int(rd.year) - int(ru[:4])] += 1
    print(" years from ruling year to revocation year:", sorted(age.items()))
    for back in (0, 1):
        pred = {e: third_due(r, back) for e, r in nev.items()}
        inwin = {e for e, x in pred.items() if x and T < x <= end}
        hit = sum(1 for e in inwin if e in revd)
        exact = sum(1 for e in inwin if e in revd and revd[e] == pred[e])
        print(f" rule back={back}: predicted in window {len(inwin)} | revoked {hit} | exact date {exact} | revoked-but-not-predicted {len(revd)-hit}")
    # simple rule: ruling year 2 or 3 years before snapshot year
    for lo, hi in ((2, 3), (2, 4)):
        cand = {e for e, r in nev.items() if valid(r["RULING"]) and lo <= T.year - int(r["RULING"][:4]) <= hi}
        hit = sum(1 for e in cand if e in revd)
        print(f" simple rule (ruling {lo}-{hi} yrs before snapshot): flagged {len(cand)} | revoked {hit} of {len(revd)}")
