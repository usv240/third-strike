"""Pilot cohort sealed Dec 13, 2026: Georgia must-file groups with two missing years whose last day is
Dec 15 2026, Jan 15 2027 or Feb 15 2027, plus never-filed groups whose first due date is Jan to Mar 2027.
Groups whose e-Postcard filing is newer than the master file record are left out (already filed)."""
import csv, sys, collections, datetime as dt
d, out = sys.argv[1], sys.argv[2]
def due(period, k):
    y, m = int(period[:4]) + k, int(period[4:6]); m += 5
    if m > 12: y, m = y + 1, m - 12
    return dt.date(y, m, 15)
def due_of(y, m):
    m += 5
    if m > 12: y, m = y + 1, m - 12
    return dt.date(y, m, 15)
def valid(p): return len(p) == 6 and p.isdigit() and 1990 <= int(p[:4]) <= 2027 and 1 <= int(p[4:]) <= 12
def must_file(r): return r["FILING_REQ_CD"] in ("01", "02") or r["PF_FILING_REQ_CD"] not in ("0", "00", "")
bmf = {r["EIN"]: r for r in csv.DictReader(open(d + "/eo_ga.csv", encoding="utf-8", errors="replace"))}
ep = {}
with open(d + "/data-download-epostcard.txt", encoding="utf-8", errors="replace") as f:
    for line in f:
        p = line.rstrip("\n").split("|")
        if len(p) > 8 and p[0].strip() in bmf:
            ep[p[0].strip()] = p
T = dt.date(2026, 12, 13)
rows = []; skipped = 0
for e, r in bmf.items():
    if not must_file(r): continue
    p = r["TAX_PERIOD"]; epy = ep.get(e, [None, ""])[1].strip()
    if valid(p):
        ds = [due(p, k) for k in (1, 2, 3)]
        if sum(x <= T for x in ds) != 2: continue
        if ds[2] not in (dt.date(2026,12,15), dt.date(2027,1,15), dt.date(2027,2,15)): continue
        if epy.isdigit() and int(epy) >= int(p[:4]) + 1: skipped += 1; continue
        cohort = {12: "dec15_comparison", 1: "jan15", 2: "feb15"}[ds[2].month]
        rows.append((cohort, e, r, ds[2], p))
    else:
        ru, ap = r["RULING"], r["ACCT_PD"]
        if epy.isdigit() or not valid(ru) or not ap.isdigit() or not 1 <= int(ap) <= 12: continue
        y, m, a = int(ru[:4]), int(ru[4:]), int(ap)
        fy = y if a >= m else y + 1
        first = due_of(fy, a)
        if dt.date(2027,1,1) <= first <= dt.date(2027,3,31):
            rows.append(("new_group", e, r, first, ""))
c = collections.Counter(x[0] for x in rows)
print("cohort counts:", dict(c), "| left out as already filed on e-Postcard:", skipped)
with open(out + "/pilot-cohort.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["cohort", "ein", "name", "city", "zip", "group_exemption", "ntee", "filing_code", "latest_period", "date", "public_contact_url", "reached", "unit_name"])
    for cohort, e, r, dd, p in sorted(rows, key=lambda x: (x[0], x[3], x[2]["NAME"])):
        w.writerow([cohort, e, r["NAME"], r["CITY"], r["ZIP"][:5], r["GROUP"], r["NTEE_CD"], r["FILING_REQ_CD"], p, dd.isoformat(), "", "", r["SORT_NAME"].strip()])
# Georgia PTA gift: units under the group exemption most common among names containing PTA
g = collections.Counter(r["GROUP"] for r in bmf.values() if " PTA" in " " + r["NAME"] and r["GROUP"] not in ("", "0000"))
gid = g.most_common(1)[0][0]
units = [r for r in bmf.values() if r["GROUP"] == gid]
st = collections.Counter()
with open(out + "/georgia-pta-units-by-date.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["ein", "name", "city", "latest_period_on_file", "years_missing", "file_by"])
    res = []
    for r in units:
        p = r["TAX_PERIOD"]; epy = ep.get(r["EIN"], [None, ""])[1].strip()
        if valid(p):
            ds = [due(p, k) for k in (1, 2, 3)]; n = sum(x <= T for x in ds)
            nxt = next((x for x in ds if x > T), None)
        else: n, nxt = None, None
        st[n] += 1
        res.append((r, p, n, nxt))
    for r, p, n, nxt in sorted(res, key=lambda x: (-(x[2] or 0), x[3] or dt.date(2100,1,1))):
        w.writerow([r["EIN"], r["NAME"], r["CITY"], p, "" if n is None else n, nxt.isoformat() if nxt else ""])
print("Georgia PTA group exemption", gid, "units", len(units), "| years missing:", dict(st))
