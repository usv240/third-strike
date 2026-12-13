"""Build the eval set for the "Could this be wrong?" debate test.

Snapshot: the Georgia IRS master file as it stood on November 16, 2025. Each group is classified
by pipeline/rules.py exactly as the site would have done that day (revocations known by then only,
no e-Postcard rows, since that file cannot be rebuilt as it stood). Groups with two missing years
whose third due date falls by October 15, 2026 get a known outcome from later IRS files:

  revoked  the revocation list (December 2026) dates a revocation inside the window;
  filed    the master file of December 2026 shows a newer tax period;
  other    neither.

Rates quoted in the fact sheets come from the November 2024 test only, so no fact leaks an outcome.
Names are left out: the debate sees only the numbered facts.

Usage: python -I pipeline/eval/build_eval_set.py <irs-data-dir> <out.jsonl> [n=200]
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import rules  # noqa: E402

T = dt.date(2025, 11, 16)
END = dt.date(2026, 10, 15)
MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}


def pdate(s: str) -> dt.date | None:
    s = s.strip()
    if not s:
        return None
    a = s.split("-")
    try:
        return dt.date(int(a[2]), MON[a[1].upper()], int(a[0]))
    except (IndexError, KeyError, ValueError):
        return None


def load(fn: str) -> dict[str, dict]:
    with open(fn, encoding="utf-8", errors="replace") as f:
        return {r["EIN"]: r for r in csv.DictReader(f)}


def iso(d: dt.date | None) -> str | None:
    return d.isoformat() if d else None


def main() -> None:
    data, out = sys.argv[1], sys.argv[2]
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 200
    snap = load(os.path.join(data, "eo_ga_20251116175537.csv"))
    later = load(os.path.join(data, "eo_ga.csv"))
    rev: dict[str, list] = {}
    with open(os.path.join(data, "data-download-revocation.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 11 or not p[0].strip().isdigit() or p[0].strip() not in snap:
                continue
            rd = pdate(p[9])
            if rd:
                rev.setdefault(p[0].strip(), []).append((rd, pdate(p[10]), pdate(p[11]) if len(p) > 11 else None))

    pool = []
    for e, r in snap.items():
        known = [x for x in rev.get(e, []) if x[0] <= T and (x[1] is None or x[1] <= T)]
        s = rules.classify(
            filing_req=r["FILING_REQ_CD"], pf_filing_req=r["PF_FILING_REQ_CD"], tax_period=r["TAX_PERIOD"],
            ruling=r["RULING"], acct_pd=r["ACCT_PD"], revocations=known, as_of=T, today=T,
        )
        if s.status != "two" or not s.cancel_on or s.cancel_on > END:
            continue
        if any(T < x[0] <= END for x in rev.get(e, [])):
            outcome = "revoked"
        else:
            r2 = later.get(e)
            p1, p2 = rules.valid_period(r["TAX_PERIOD"]), rules.valid_period(r2["TAX_PERIOD"]) if r2 else None
            outcome = "filed" if (p1 and p2 and p2 > p1) else "other"
        ge = r["GROUP"].strip()
        pool.append({
            "ein": int(e),
            "outcome": outcome,
            "org": {
                "display_name": "this group", "name": "", "status": s.status, "missing": s.missing, "rule": s.rule,
                "latest_period": rules.valid_period(r["TAX_PERIOD"]), "ruling_ym": rules.valid_period(r["RULING"]),
                "next_due": iso(s.next_due), "file_by": iso(s.file_by), "cancel_on": iso(s.cancel_on),
                "extended_last_day": iso(s.extended_last_day), "revoked_on": None, "reinstated_on": None,
                "filing_req": int(r["FILING_REQ_CD"]) if r["FILING_REQ_CD"].strip().isdigit() else None,
                "pf_filing_req": int(r["PF_FILING_REQ_CD"]) if r["PF_FILING_REQ_CD"].strip().isdigit() else None,
                "as_of": T.isoformat(), "group_exemption": int(ge) if ge.isdigit() and int(ge) > 0 else None,
            },
        })

    pool.sort(key=lambda x: x["ein"])
    sample = random.Random(20261213).sample(pool, min(n, len(pool)))
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        for row in sample:
            f.write(json.dumps(row) + "\n")

    def mix(rows):
        c = {"filed": 0, "revoked": 0, "other": 0}
        for x in rows:
            c[x["outcome"]] += 1
        return c
    print(json.dumps({"snapshot": T.isoformat(), "window_end": END.isoformat(), "eligible": len(pool),
                      "eligible_outcomes": mix(pool), "sample": len(sample), "sample_outcomes": mix(sample),
                      "sample_code01": sum(1 for x in sample if x["org"]["filing_req"] == 1),
                      "sample_group_exemption": sum(1 for x in sample if x["org"]["group_exemption"])}))


if __name__ == "__main__":
    main()
