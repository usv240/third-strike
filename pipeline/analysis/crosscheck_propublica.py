"""Cross-check loaded groups against a second public source: ProPublica's Nonprofit Explorer API.

The sample (crosscheck/sample.csv) is 300 groups that file Form 990 or 990-EZ, drawn from the production database by a
fixed seed: 100 with two years missing, 100 with one, 100 on track. ProPublica holds 990, 990-EZ and 990-PF returns, not
the e-Postcard, so the sample is 990 and 990-EZ filers. For each group it compares two things:

1. The master file: our TAX_PERIOD against the one in ProPublica's own copy of the IRS master file, read and loaded by a
   different team with different code. A difference is explained only by the two copies' dates.
2. The returns: the newest return ProPublica lists (e-filed data and scanned PDFs) against our latest tax year. A newer
   return there would contradict a "missing" answer here; an older one is the IRS's slower release of return data.

Usage: python -I pipeline/analysis/crosscheck_propublica.py SAMPLE.csv CACHE_DIR OUT_DIR
CACHE_DIR holds the downloaded JSON (untrusted, kept out of the repo). OUT_DIR gets results.csv and summary.json.
Data from ProPublica Nonprofit Explorer (https://projects.propublica.org/nonprofits/), which republishes IRS data.
"""
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.request

API = "https://projects.propublica.org/nonprofits/api/v2/organizations/{}.json"
UA = "third-strike-crosscheck/1.0 (+https://third-strike.amplify.app/proof)"


def fetch(ein, cache):
    path = os.path.join(cache, f"{int(ein):09d}.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    for attempt in range(4):
        req = urllib.request.Request(API.format(int(ein)), headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = json.loads(r.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                body = {"not_found": True}
                break
            if e.code == 429 or e.code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            raise
    else:
        raise RuntimeError(f"no answer for {ein}")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(body, f)
    time.sleep(1.1)  # well under any reasonable rate for a free public API
    return body


def yyyymm(v):
    """'2023-12-01' or 202312 or '' -> 202312 or None."""
    if v in (None, "", 0):
        return None
    s = str(v).replace("-", "")
    return int(s[:6]) if s[:6].isdigit() else None


def classify(row, body):
    ours = yyyymm(row["latest_period"])
    if body.get("not_found"):
        return {"bmf": "not_listed", "bmf_gap_years": None, "returns": "not_listed", "pp_tax_period": None, "pp_newest_return": None, "pp_copy": None}
    org = body.get("organization") or {}
    pp_bmf = yyyymm(org.get("tax_period"))
    copy = str(org.get("data_source") or "")  # e.g. "current_2026_11_19": the date of their master file copy
    bmf = "agree" if pp_bmf == ours else ("ours_newer" if (ours or 0) > (pp_bmf or 0) else "theirs_newer")
    gap_years = round(((ours or 0) // 100 - (pp_bmf or 0) // 100)) if ours and pp_bmf and bmf != "agree" else None
    periods = [f.get("tax_prd") for f in (body.get("filings_with_data") or []) + (body.get("filings_without_data") or [])]
    periods = [p for p in (yyyymm(p) for p in periods) if p]
    newest = max(periods) if periods else None
    if newest is None:
        ret = "no_returns"
    elif newest == ours:
        ret = "agree"
    elif ours is None or newest > ours:
        ret = "newer_there"
    else:
        ret = "older_there"
    return {"bmf": bmf, "bmf_gap_years": gap_years, "returns": ret, "pp_tax_period": pp_bmf, "pp_newest_return": newest, "pp_copy": copy}


def main(sample, cache, out):
    os.makedirs(cache, exist_ok=True)
    os.makedirs(out, exist_ok=True)
    with open(sample, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    results = []
    for i, row in enumerate(rows):
        c = classify(row, fetch(row["ein"], cache))
        results.append({**row, **c})
        if (i + 1) % 25 == 0:
            print(f"{i + 1} of {len(rows)}", file=sys.stderr)
    with open(os.path.join(out, "results.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(results[0].keys()))
        w.writeheader()
        w.writerows(results)

    def count(key, rs):
        d = {}
        for r in rs:
            d[r[key]] = d.get(r[key], 0) + 1
        return dict(sorted(d.items()))

    strata = {}
    for r in results:
        s = "two" if r["status"].startswith("two") else r["status"]
        strata.setdefault(s, []).append(r)
    summary = {
        "n": len(results),
        "copies": count("pp_copy", results),
        "bmf": count("bmf", results),
        "bmf_gap_years": count("bmf_gap_years", [r for r in results if r["bmf_gap_years"] is not None]),
        "returns": count("returns", results),
        "by_status": {s: {"n": len(rs), "bmf": count("bmf", rs), "returns": count("returns", rs)} for s, rs in strata.items()},
        "newer_there": [
            {k: r[k] for k in ("ein", "status", "latest_period", "pp_tax_period", "pp_newest_return", "as_of")}
            for r in results if r["returns"] == "newer_there"
        ],
        "bmf_differs": [
            {k: r[k] for k in ("ein", "status", "latest_period", "pp_tax_period", "pp_copy", "as_of")}
            for r in results if r["bmf"] not in ("agree", "not_listed")
        ],
    }
    with open(os.path.join(out, "summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(json.dumps({k: summary[k] for k in ("n", "copies", "bmf", "returns", "by_status")}, indent=2))


if __name__ == "__main__":
    main(*sys.argv[1:4])
