import csv, sys, collections, datetime as dt
d = sys.argv[1]
MON = {m:i+1 for i,m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
def pdate(s):
    s=s.strip()
    if not s: return None
    a=s.split("-"); return dt.date(int(a[2]), MON[a[1]], int(a[0]))
def load(fn):
    with open(fn, encoding="utf-8", errors="replace") as f:
        return {r["EIN"]: r for r in csv.DictReader(f)}
def valid(p): return len(p)==6 and p.isdigit() and 1990<=int(p[:4])<=2027 and 1<=int(p[4:])<=12
def must_file(r): return r["FILING_REQ_CD"] in ("01","02") or r["PF_FILING_REQ_CD"] not in ("0","00","")
rev = collections.defaultdict(list)
with open(d+"/data-download-revocation.txt", encoding="utf-8", errors="replace") as f:
    for line in f:
        p=line.rstrip("\n").split("|")
        if len(p)<11 or not p[0].strip().isdigit(): continue
        rev[p[0].strip()].append(pdate(p[9]))
snaps=(("eo_ga_20241125124910.csv",dt.date(2024,11,25),dt.date(2025,11,15)),("eo_ga_20251116175537.csv",dt.date(2025,11,16),dt.date(2026,10,15)))
loaded={fn:load(d+"/"+fn) for fn,_,_ in snaps}
allein=set().union(*[set(s) for s in loaded.values()])
# e-Postcard filings with tax-year end before the snapshot
ep=collections.defaultdict(list)
with open(d+"/data-download-epostcard.txt", encoding="utf-8", errors="replace") as f:
    for line in f:
        p=line.split("|",4)
        if len(p)<3: continue
        e=p[0].strip()
        if e in allein: ep[e].append(p[1].strip())
for fn,T,end in snaps:
    snap=loaded[fn]
    mf={e:r for e,r in snap.items() if must_file(r)}
    revd={e for e in mf if any(x and T<x<=end for x in rev.get(e,[]))}
    nobmf={e for e in revd if not valid(mf[e]["TAX_PERIOD"])}
    noep={e for e in nobmf if not any(y.isdigit() and int(y)<T.year for y in ep.get(e,[]))}
    print(f"{T}: must-file GA groups revoked in window {len(revd)}; no 990-series period in BMF {len(nobmf)} ({len(nobmf)/len(revd):.0%}); and no e-Postcard on record either {len(noep)} ({len(noep)/len(revd):.0%})")
