import sys, csv, datetime as dt
d = sys.argv[1]
def load(fn): return {r["EIN"]: r for r in csv.DictReader(open(fn, encoding="utf-8", errors="replace"))}
def valid(p): return len(p)==6 and p.isdigit() and 1990<=int(p[:4])<=2027 and 1<=int(p[4:])<=12
def must_file(r): return r["FILING_REQ_CD"] in ("01","02") or r["PF_FILING_REQ_CD"] not in ("0","00","")
def due_of(y,m):
    m+=5
    if m>12: y,m=y+1,m-12
    return dt.date(y,m,15)
a = load(d+"/eo_ga_20241125124910.csv"); b = load(d+"/eo_ga_20251116175537.csv")
n=f=0
for e,r in a.items():
    if not must_file(r) or valid(r["TAX_PERIOD"]): continue
    ru,ap=r["RULING"],r["ACCT_PD"]
    if not valid(ru) or not ap.isdigit() or not 1<=int(ap)<=12: continue
    y,m,ac=int(ru[:4]),int(ru[4:]),int(ap); fy=y if ac>=m else y+1
    if dt.date(2025,1,1)<=due_of(fy,ac)<=dt.date(2025,3,31):
        n+=1; r2=b.get(e)
        if r2 and valid(r2["TAX_PERIOD"]): f+=1
print(f"New Georgia groups with a first due date Jan to Mar 2025: {n}; first form on the master file by Nov 2025: {f} ({f/n:.0%})")
