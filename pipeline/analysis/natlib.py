"""Shared helpers for the national scripts. Loaded with exec() by each task script
(python -I drops the script folder from sys.path, so a plain import would not find it).
Rule A and must_file match backtest.py exactly."""
import csv, collections, datetime as dt, re, os

MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}

def pdate(s):
    s = s.strip()
    if not s: return None
    a = s.split("-")
    try: return dt.date(int(a[2]), MON[a[1]], int(a[0]))
    except (KeyError, ValueError, IndexError): return None

def due(period, k):
    y, m = int(period[:4]) + k, int(period[4:6])
    m += 5
    if m > 12: y, m = y + 1, m - 12
    return dt.date(y, m, 15)

def valid_period(p):
    return len(p) == 6 and p.isdigit() and 1990 <= int(p[:4]) <= 2027 and 1 <= int(p[4:]) <= 12

def must_file(r):
    return r["FILING_REQ_CD"] in ("01", "02") or r["PF_FILING_REQ_CD"] not in ("0", "00", "")

def strikes(r, T):
    """(number of missed yearly due dates up to 3, [d1, d2, d3]) or None if no valid TAX_PERIOD."""
    p = r["TAX_PERIOD"]
    if not valid_period(p): return None
    ds = [due(p, k) for k in (1, 2, 3)]
    return sum(1 for x in ds if x <= T), ds

def load_csv(fn):
    with open(fn, encoding="utf-8", errors="replace", newline="") as f:
        return {r["EIN"]: r for r in csv.DictReader(f)}

def load_national(root):
    out = {}
    for i in (1, 2, 3, 4):
        out.update(load_csv(os.path.join(root, "dl-irs-national", f"eo{i}.csv")))
    return out

def load_revocations(root):
    """EIN -> list of (revocation date col 10, posting date col 11, reinstatement date col 12, state)."""
    rev = collections.defaultdict(list)
    with open(os.path.join(root, "irs-data", "data-download-revocation.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 11 or not p[0].strip().isdigit(): continue
            rev[p[0].strip()].append((pdate(p[9]), pdate(p[10]), pdate(p[11]) if len(p) > 11 else None, p[5].strip()))
    return rev

KW = ("PTA", "PTO", "PTSA", "BOOSTER", "LITTLE LEAGUE", "YOUTH", "ATHLETIC", "BAND")
# word-boundary match; BOOSTER also catches BOOSTERS, ATHLETIC catches ATHLETICS
KW_RE = re.compile(r"\b(PTA|PTO|PTSA|BOOSTERS?|LITTLE LEAGUE|YOUTH|ATHLETICS?|BAND)\b")

def pct(a, b): return f"{a / b:.1%}" if b else "n/a"
