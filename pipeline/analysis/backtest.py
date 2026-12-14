import csv, sys, collections, datetime as dt
d = sys.argv[1]
MON = {m:i+1 for i,m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
def pdate(s):
    s = s.strip()
    if not s: return None
    a = s.split("-")
    return dt.date(int(a[2]), MON[a[1]], int(a[0]))
def due(period, k):
    """due date of the return for the period k years after `period` (YYYYMM)."""
    y, m = int(period[:4]) + k, int(period[4:6])
    m += 5
    if m > 12: y, m = y + 1, m - 12
    return dt.date(y, m, 15)
def load(fn):
    out = {}
    with open(fn, encoding="utf-8", errors="replace") as f:
        for r in csv.DictReader(f):
            out[r["EIN"]] = r
    return out
def must_file(r):
    return r["FILING_REQ_CD"] in ("01", "02") or r["PF_FILING_REQ_CD"] not in ("0", "00", "")
def valid_period(p):
    return len(p) == 6 and p.isdigit() and 1990 <= int(p[:4]) <= 2027 and 1 <= int(p[4:]) <= 12
def strikes(r, T):
    p = r["TAX_PERIOD"]
    if not valid_period(p): return None
    ds = [due(p, k) for k in (1, 2, 3)]
    n = sum(1 for x in ds if x <= T)
    return n, ds
# revocations
rev = collections.defaultdict(list)
with open(d + "/data-download-revocation.txt", encoding="utf-8", errors="replace") as f:
    for line in f:
        p = line.rstrip("\n").split("|")
        if len(p) < 11 or not p[0].strip().isdigit(): continue
        rev[p[0].strip()].append((pdate(p[9]), pdate(p[10]), pdate(p[11]) if len(p) > 11 else None, p[5], p[1]))
now = load(d + "/eo_ga.csv")

def backtest(fn, T, horizon_end, later):
    snap = load(fn)
    print(f"\n=== Backtest: snapshot {T}, groups in file {len(snap)}")
    flagged = {}; one = 0; nev = 0; filers = 0
    for ein, r in snap.items():
        if not must_file(r): continue
        filers += 1
        s = strikes(r, T)
        if s is None: nev += 1; continue
        n, ds = s
        if n == 2: flagged[ein] = ds[2]
        elif n == 1: one += 1
    print("must-file groups", filers, "| one strike", one, "| TWO strikes (flagged)", len(flagged), "| no filing on record", nev)
    # outcome of flagged
    out = collections.Counter(); exact = 0
    for ein, d3 in flagged.items():
        if d3 > horizon_end: out["third due date after test window"] += 1; continue
        revd = [x for x in rev.get(ein, []) if x[0] and T < x[0] <= horizon_end]
        if revd:
            out["REVOKED"] += 1
            if revd[0][0] == d3: exact += 1
            continue
        r2 = later.get(ein)
        if r2 is None: out["gone from later file, not on revocation list"] += 1
        elif valid_period(r2["TAX_PERIOD"]) and r2["TAX_PERIOD"] > snap[ein]["TAX_PERIOD"]: out["filed in time (saved)"] += 1
        else: out["still listed, no new filing recorded"] += 1
    print("outcome of flagged:", out.most_common())
    print("revoked on the exact predicted date:", exact)
    # recall: GA revocations in window
    tot = 0; inflag = 0; insnap = 0; why = collections.Counter()
    for ein, lst in rev.items():
        for x in lst:
            if x[3] == "GA" and x[0] and T < x[0] <= horizon_end:
                tot += 1
                if ein in flagged: inflag += 1
                elif ein in snap:
                    insnap += 1
                    r = snap[ein]; s = strikes(r, T)
                    if not must_file(r): why["in file, coded as not required to file"] += 1
                    elif s is None: why["in file, no filing on record (new group)"] += 1
                    else: why[f"in file, {s[0]} strikes by our count"] += 1
                else: why["not in snapshot file at all"] += 1
    print(f"GA revocations dated in window: {tot} | flagged in advance: {inflag} | missed: {tot-inflag}")
    print("missed breakdown:", why.most_common())
    return snap

s25 = load(d + "/eo_ga_20251116175537.csv")
backtest(d + "/eo_ga_20241125124910.csv", dt.date(2024,11,25), dt.date(2025,11,15), s25)
backtest(d + "/eo_ga_20251116175537.csv", dt.date(2025,11,16), dt.date(2026,10,15), now)

# --- current at-risk list for Georgia
T = dt.date(2026,12,12)
two = []; one = 0; nev = 0; filers = 0; three = 0
for ein, r in now.items():
    if not must_file(r): continue
    filers += 1
    s = strikes(r, T)
    if s is None: nev += 1; continue
    n, ds = s
    if n == 2: two.append((ds[2], r))
    elif n == 1: one += 1
    elif n == 3: three += 1
print(f"\n=== Georgia today ({T}): must-file {filers} | one strike {one} | two strikes {len(two)} | three+ (not yet posted) {three} | no filing on record {nev}")
print("two-strike revocation dates:", sorted(collections.Counter(str(x[0]) for x in two).items(), key=lambda x:-x[1])[:8])
print("two-strike by filing code:", collections.Counter(x[1]["FILING_REQ_CD"] for x in two).most_common())
kw = collections.Counter()
for d3, r in two:
    nm = r["NAME"]
    for k in ("PTA", "PTO", "PTSA", "PARENT", "BOOSTER", "LITTLE LEAGUE", "BAND", "CHURCH", "MINISTR", "YOUTH", "FOUNDATION", "ALUMNI", "GARDEN", "SCHOLARSHIP", "VETERAN", "FIRE"):
        if k in nm: kw[k] += 1
print("two-strike name keywords:", kw.most_common())
print("examples:")
shown = 0
for d3, r in sorted(two, key=lambda x: x[0]):
    if any(k in r["NAME"] for k in ("PTA", "PTO", "BOOSTER", "LITTLE LEAGUE", "PARENT TEACHER")):
        print("  ", r["NAME"], "|", r["CITY"], "| last filed period", r["TAX_PERIOD"], "| revocation date", d3)
        shown += 1
        if shown >= 12: break
