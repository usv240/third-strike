"""Build seed SQL for the local stack from the IRS bulk files.

Usage:
  python pipeline/build_seed.py --data <dir with eo_ga.csv, data-download-revocation.txt, data-download-epostcard.txt>
                                --as-of 2026-12-08 --out seed/georgia.sql [--full]

Without --full, the seed keeps every Georgia group with two or more missing years, every
group with a cancellation on the IRS list that the master file still lists, every local
unit under the largest PTA group exemption, and a sample of the rest (about 5,000 rows).
With --full it keeps every group.

Groups the IRS has cancelled that have left the master file come from the IRS list of
cancelled groups; pipeline/build_national.py writes them, Georgia's in a file of its own.
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import rules  # noqa: E402

MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}

SAMPLE = {
    "EIN": "001234567", "NAME": "MAPLE RIDGE BAND BOOSTERS INC", "SORT_NAME": "", "CITY": "MAPLE RIDGE", "STATE": "GA",
    "ZIP": "30000", "GROUP": "0000", "SUBSECTION": "03", "NTEE_CD": "B11", "RULING": "201608", "FILING_REQ_CD": "02",
    "PF_FILING_REQ_CD": "0", "ACCT_PD": "12", "TAX_PERIOD": "202312",
}


def pdate(s: str) -> dt.date | None:
    s = s.strip()
    if not s:
        return None
    a = s.split("-")
    return dt.date(int(a[2]), MON[a[1]], int(a[0]))


def q(v) -> str:
    if v is None or v == "":
        return "null"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, dt.date):
        return f"'{v.isoformat()}'"
    return "'" + str(v).replace("'", "''") + "'"


def read_loaded(path: str | None) -> dict[int, tuple[int | None, int, dt.date | None]]:
    """The groups the site holds: ein|latest_period|missing|cancel_on, one per line (scripts/loaded-groups.sql writes it)."""
    out = {}
    if path:
        with open(path, encoding="utf-8") as f:
            for line in f:
                p = (line.strip() + "|||").split("|")
                if p[0]:
                    out[int(p[0])] = (int(p[1]) if p[1] else None, int(p[2] or 0), dt.date.fromisoformat(p[3]) if p[3] else None)
    return out


def hold_period(loaded, new_period: int | None, as_of: dt.date, list_date: dt.date) -> bool:
    """True when a form first shows in the IRS files after the group's last day.

    The files carry the year a form is for and leave out the day it was sent. A form that shows up only after the third
    due date may have been late, and a late form does not stop the cancellation. The group keeps the answer it had, which
    asks the treasurer when the form went in, until the IRS list settles it or a year has gone by.
    """
    if not loaded or new_period is None:
        return False
    period, missing, cancel_on = loaded
    if missing < 2 or not cancel_on or new_period <= (period or 0):
        return False
    return rules.business_day_on_or_after(cancel_on) < list_date and (as_of - cancel_on).days <= rules.STALE_DAYS


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--as-of", required=True)
    ap.add_argument("--today", default=None)
    # The posting date of each IRS file, as /status shows them. Each defaults to --as-of, the master file's date.
    ap.add_argument("--bmf-date", default=None)
    ap.add_argument("--epostcard-date", default=None)
    ap.add_argument("--revocation-date", default=None)
    ap.add_argument("--out", required=True)
    ap.add_argument("--loaded", default=None, help="the groups the site holds, from scripts/loaded-groups.sql (see hold_period)")
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--counts-json", default=None, help="also write row counts by status, the sample left out, for pipeline/irs_watch.py")
    a = ap.parse_args()
    as_of = dt.date.fromisoformat(a.as_of)
    file_dates = {k: dt.date.fromisoformat(getattr(a, k) or a.as_of) for k in ("bmf_date", "epostcard_date", "revocation_date")}
    today = dt.date.fromisoformat(a.today) if a.today else dt.date.today()

    with open(os.path.join(a.data, "eo_ga.csv"), encoding="utf-8", errors="replace") as f:
        bmf = {r["EIN"]: r for r in csv.DictReader(f)}
    bmf[SAMPLE["EIN"]] = SAMPLE

    rev: dict[str, list] = collections.defaultdict(list)
    with open(os.path.join(a.data, "data-download-revocation.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 11 or not p[0].strip().isdigit():
                continue
            e = p[0].strip()
            if e in bmf:
                rd = pdate(p[9])
                if rd:
                    rev[e].append((rd, pdate(p[10]), pdate(p[11]) if len(p) > 11 else None))

    # e-Postcard: EIN | tax year | name | receipts flag | terminated flag | period begin | period end (MM-DD-YYYY) | ...
    # Only the period end is read; the officer name and address columns are never read or stored.
    ep: dict[str, str] = {}
    with open(os.path.join(a.data, "data-download-epostcard.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.split("|", 8)
            if len(p) > 6 and p[0].strip() in bmf:
                end = p[6].strip().split("-")
                if len(end) == 3 and end[0].isdigit() and end[2].isdigit():
                    per = f"{int(end[2]):04d}{int(end[0]):02d}"
                    if per > ep.get(p[0].strip(), ""):
                        ep[p[0].strip()] = per

    held = 0
    for e, was in read_loaded(a.loaded).items():
        k = f"{e:09d}"
        r = bmf.get(k)
        new = max(filter(None, [rules.valid_period(r["TAX_PERIOD"]), rules.valid_period(ep.get(k, ""))]), default=None) if r else None
        if hold_period(was, new, as_of, file_dates["epostcard_date"]):
            r["TAX_PERIOD"], held = str(was[0] or ""), held + 1
            ep.pop(k, None)

    name_count = collections.Counter((r["NAME"], r["GROUP"]) for r in bmf.values())
    pta_group = collections.Counter(r["GROUP"] for r in bmf.values() if " PTA" in " " + r["NAME"] and r["GROUP"] not in ("", "0000")).most_common(1)[0][0]

    rows = []
    for e, r in bmf.items():
        s = rules.classify(
            filing_req=r["FILING_REQ_CD"], pf_filing_req=r["PF_FILING_REQ_CD"], tax_period=r["TAX_PERIOD"],
            ruling=r["RULING"], acct_pd=r["ACCT_PD"], revocations=rev.get(e, []), as_of=as_of, today=today,
            epostcard_period=ep.get(e, ""),
        )
        umbrella = name_count[(r["NAME"], r["GROUP"])] >= 20 and r["GROUP"] not in ("", "0000")
        rows.append((e, r, s, umbrella))

    if not a.full:
        rnd = random.Random(20261213)
        keep = []
        for e, r, s, u in rows:
            at_risk = s.status in ("one", "two", "two_recent", "three_pending")
            if at_risk and s.missing >= 2 or s.revoked_on or r["GROUP"] == pta_group or e == SAMPLE["EIN"]:
                keep.append((e, r, s, u))
            elif s.status in ("clear", "new", "one") and rnd.random() < 0.012:
                keep.append((e, r, s, u))
            # A slice of the restored groups (Rule R) and of the records to check, so every kind of card opens locally.
            elif (s.rule == "R" or s.status == "unclear") and rnd.random() < 0.25:
                keep.append((e, r, s, u))
        rows = keep

    counts = collections.Counter(s.visible for _, _, s, _ in rows)
    if a.counts_json:
        import json
        real = [(e, s) for e, _, s, _ in rows if e != SAMPLE["EIN"]]
        sample = next((s.status for e, _, s, _ in rows if e == SAMPLE["EIN"]), None)
        with open(a.counts_json, "w", encoding="utf-8") as cj:
            json.dump({"rows": len(real), "by_status": dict(collections.Counter(s.status for _, s in real)), "sample_status": sample}, cj, indent=2)
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with open(a.out, "w", encoding="utf-8", newline="\n") as out:
        out.write("-- Generated by pipeline/build_seed.py from public IRS files. Re-runnable.\n")
        out.write(f"-- {len(rows)} Georgia groups, IRS files dated {as_of}. The sample group (EIN 00-1234567) is made up.\n")
        out.write("insert into public.data_release (id, bmf_date, epostcard_date, revocation_date, as_of, built_at, counts) values "
                  f"(1, {q(file_dates['bmf_date'])}, {q(file_dates['epostcard_date'])}, {q(file_dates['revocation_date'])}, {q(as_of)}, now(), {q(str(dict(counts)).replace(chr(39), chr(34)))}::jsonb) "
                  "on conflict (id) do update set bmf_date = excluded.bmf_date, epostcard_date = excluded.epostcard_date, "
                  "revocation_date = excluded.revocation_date, as_of = excluded.as_of, counts = excluded.counts, built_at = now();\n")
        batch = []
        for e, r, s, u in rows:
            def per(p):
                v = rules.valid_period(p)
                return v
            vals = (
                int(e), r["NAME"].strip(), r["SORT_NAME"].strip() or None, rules.display_name(r["NAME"], r["SORT_NAME"], u),
                rules.nice_case(r["CITY"]) if r["CITY"].strip() else None, r["STATE"].strip() or None, r["ZIP"][:5] or None,
                int(r["GROUP"]) if r["GROUP"].strip().isdigit() and int(r["GROUP"]) else None,
                int(r["SUBSECTION"]) if r["SUBSECTION"].strip().isdigit() else None, r["NTEE_CD"].strip() or None,
                rules.valid_ruling(r["RULING"]), int(r["FILING_REQ_CD"]) if r["FILING_REQ_CD"].strip().isdigit() else None,
                int(r["PF_FILING_REQ_CD"]) if r["PF_FILING_REQ_CD"].strip().isdigit() else None,
                int(r["ACCT_PD"]) if r["ACCT_PD"].strip().isdigit() else None,
                max(filter(None, [per(r["TAX_PERIOD"]), per(ep.get(e, ""))]), default=None),
                s.rule, s.missing, s.status, s.next_due, s.file_by, s.cancel_on, s.extended_last_day, s.revoked_on, s.reinstated_on, 1,
            )
            batch.append("(" + ", ".join(q(v) for v in vals) + ")")
            if len(batch) == 500:
                out.write(INSERT + ",\n".join(batch) + CONFLICT)
                batch = []
        if batch:
            out.write(INSERT + ",\n".join(batch) + CONFLICT)
        rv = [(e, x) for e, _, _, _ in rows for x in rev.get(e, [])]
        for i in range(0, len(rv), 1000):
            out.write("insert into public.revocation (ein, revoked_on, posted_on, reinstated_on) values\n")
            out.write(",\n".join(f"({int(e)}, {q(x[0])}, {q(x[1])}, {q(x[2])})" for e, x in rv[i:i + 1000]))
            out.write("\non conflict (ein, revoked_on) do nothing;\n")
        if a.full:
            n = sum(1 for e, _, _, _ in rows if e != SAMPLE["EIN"])
            out.write("insert into public.state_load (state, scope, groups, in_irs_file, as_of) values "
                      f"('GA', 'full', {n}, {n}, {q(as_of)}) on conflict (state) do update set scope = excluded.scope, "
                      "groups = excluded.groups, in_irs_file = excluded.in_irs_file, as_of = excluded.as_of, loaded_at = now();\n")
    print(f"wrote {a.out}: {len(rows)} groups; {dict(counts)}; PTA group {pta_group}; {held} held")


INSERT = ("insert into public.org (ein, name, sort_name, display_name, city, state, zip5, group_exemption, subsection, ntee, "
          "ruling_ym, filing_req, pf_filing_req, acct_pd, latest_period, rule, missing, status, next_due, file_by, cancel_on, "
          "extended_last_day, revoked_on, reinstated_on, release_id) values\n")
# A reload moves every column, the IRS record and the answer together, so the date guard checks each row as a whole.
CONFLICT = ("\non conflict (ein) do update set name = excluded.name, sort_name = excluded.sort_name, display_name = excluded.display_name, "
            "city = excluded.city, state = excluded.state, zip5 = excluded.zip5, group_exemption = excluded.group_exemption, "
            "subsection = excluded.subsection, ntee = excluded.ntee, ruling_ym = excluded.ruling_ym, filing_req = excluded.filing_req, "
            "pf_filing_req = excluded.pf_filing_req, acct_pd = excluded.acct_pd, latest_period = excluded.latest_period, "
            "rule = excluded.rule, missing = excluded.missing, status = excluded.status, next_due = excluded.next_due, "
            "file_by = excluded.file_by, cancel_on = excluded.cancel_on, extended_last_day = excluded.extended_last_day, "
            "revoked_on = excluded.revoked_on, reinstated_on = excluded.reinstated_on, release_id = excluded.release_id;\n")

if __name__ == "__main__":
    main()
