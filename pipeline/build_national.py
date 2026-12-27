"""Build seed SQL for the groups outside Georgia, from the four regional IRS master files.

Usage:
  python -I pipeline/build_national.py --bmf <dir with eo1.csv to eo4.csv> --data <dir with the revocation and e-Postcard files>
                                       --as-of 2026-12-08 --out <dir> [--counts-json <file>]

Georgia is loaded in full by build_seed.py. A full national load (about 1.9 million groups, near 2 GB with its search
indexes) would not fit the Basic plan's 1 GB per branch, so for every other state this keeps:

  - every school parent group and booster club (NTEE B94, or the same name test as the For school districts page),
  - every youth league (the named leagues, or a youth or sport word under NTEE N or O), whatever their status,
  - every other group with two missing years, past its third due date, or with a record to check, and
  - every reinstated group on a new count of three years.

A group already on the site stays on it (--loaded, from scripts/loaded-groups.sql). Without that, a group that files
its form would drop out of the "two missing years" set, no part would carry its row, and its page would keep the old answer.
A loaded group that has left every master file goes into left.sql, which takes its old row out before the cancelled parts run.

It also writes, for every state and Georgia too, the groups the IRS has cancelled that have left the master file:
each group on the IRS list of cancelled groups with no reinstatement date, posted in the three years before the IRS
file date, whose EIN is in none of the four regional master files (cancelled-<n>.sql, for public.cancelled_group).

The date rule is the same one build_seed.py uses (pipeline/rules.py), and every row goes through the database's
date guard on the way in. The output is split into parts of about 12 MB, one region of states at a time, so each
part runs as its own transaction with `aws amplifygen3 backend seed --file`. Each part is re-runnable.
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import rules  # noqa: E402
from build_seed import CONFLICT, INSERT, hold_period, pdate, q, read_loaded  # noqa: E402

# The same test as SCHOOL_NAME in lib/district.ts, so the district page finds every school group loaded here.
SCHOOL = re.compile(r"\bPTA\b|\bPTO\b|\bPTSA\b|PARENT.TEACHER|BOOSTER|BAND PARENTS|ATHLETIC (ASSOCIATION|CLUB)|SCHOOL FOUNDATION"
                    r"|EDUCATION FOUNDATION|PROJECT GRADUATION|GRAD NIGHT")
LEAGUE = re.compile(r"\b(LITTLE LEAGUE|BABE RUTH|POP WARNER|CAL RIPKEN|PONY BASEBALL|AYSO)\b")
YOUTH = re.compile(r"\b(YOUTH|JUNIOR|JR|LEAGUE|SOCCER|BASEBALL|SOFTBALL|FOOTBALL|BASKETBALL|CHEER\w*|WRESTLING|HOCKEY|LACROSSE"
                   r"|VOLLEYBALL|SWIM\w*|GYMNASTICS)\b")
# "unclear" stays in the set so a group whose record is to be checked keeps its page.
URGENT = {"two", "two_recent", "three_pending", "unclear"}
# Cancelled groups are kept when the IRS posted the cancellation in this many months before the IRS file date.
CANCELLED_MONTHS = 36
CANCELLED_INSERT = ("insert into public.cancelled_group (ein, name, display_name, city, state, zip5, subsection, revoked_on, posted_on, "
                    "times_cancelled, built_on, release_id) values\n")
CANCELLED_CONFLICT = ("\non conflict (ein) do update set name = excluded.name, display_name = excluded.display_name, city = excluded.city, "
                      "state = excluded.state, zip5 = excluded.zip5, subsection = excluded.subsection, revoked_on = excluded.revoked_on, "
                      "posted_on = excluded.posted_on, times_cancelled = excluded.times_cancelled, built_on = excluded.built_on, "
                      "release_id = excluded.release_id;\n")
# The columns this build reads. Each master file row is held as one string of these, joined by a unit separator, so the
# 1.8 million rows fit in well under half the memory full rows would take (the IRS watch runs this on AWS Lambda).
KEEP = ("NAME", "SORT_NAME", "CITY", "STATE", "ZIP", "GROUP", "SUBSECTION", "RULING", "FILING_REQ_CD", "PF_FILING_REQ_CD",
        "ACCT_PD", "TAX_PERIOD", "NTEE_CD")
SEP = "\x1f"
# The made-up sample group, which no IRS file lists.
SAMPLE_EINS = {1234567}


def unpack(packed: str) -> dict:
    return dict(zip(KEEP, packed.split(SEP)))


def reason(r: dict, status: str, rule: str | None = None) -> str | None:
    text = (r["NAME"] + " | " + r["SORT_NAME"]).upper()
    if r["NTEE_CD"].startswith("B94") or SCHOOL.search(text):
        return "school"
    if LEAGUE.search(text) or (r["NTEE_CD"][:1] in ("N", "O") and YOUTH.search(text)):
        return "youth"
    if status in URGENT:
        return "urgent"
    # A reinstated group on a new count of three years (Rule R) keeps its page: its first form of the new count is ahead.
    if rule == "R":
        return "reinstated"
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--bmf", required=True, help="folder with eo1.csv to eo4.csv")
    ap.add_argument("--data", required=True, help="folder with data-download-revocation.txt and data-download-epostcard.txt")
    ap.add_argument("--as-of", required=True)
    ap.add_argument("--today", default=None)
    ap.add_argument("--out", required=True, help="folder for national-<n>.sql")
    ap.add_argument("--max-mb", type=float, default=12)
    ap.add_argument("--counts-json", default=None)
    ap.add_argument("--loaded", default=None, help="the groups the site holds, from scripts/loaded-groups.sql, so each gets its new answer")
    ap.add_argument("--epostcard-date", default=None, help="posting date of the e-Postcard file; defaults to --as-of (see hold_period)")
    ap.add_argument("--georgia", default=None, help="eo_ga.csv, to check that the regional files carry the same Georgia rows")
    a = ap.parse_args()
    as_of = dt.date.fromisoformat(a.as_of)
    today = dt.date.fromisoformat(a.today) if a.today else dt.date.today()

    list_date = dt.date.fromisoformat(a.epostcard_date) if a.epostcard_date else as_of
    loaded = read_loaded(a.loaded)

    bmf: dict[str, str] = {}
    ga_regional = set()
    for i in (1, 2, 3, 4):
        with open(os.path.join(a.bmf, f"eo{i}.csv"), encoding="utf-8", errors="replace", newline="") as f:
            for r in csv.DictReader(f):
                if r["STATE"].strip() == "GA":
                    ga_regional.add(r["EIN"])
                    continue
                bmf[r["EIN"]] = SEP.join(r[k] for k in KEEP)
    check = None
    if a.georgia:
        with open(a.georgia, encoding="utf-8", errors="replace", newline="") as f:
            ga_file = {r["EIN"] for r in csv.DictReader(f)}
        check = {"regional_ga": len(ga_regional), "eo_ga": len(ga_file), "same": ga_regional == ga_file}

    rev: dict[str, list] = collections.defaultdict(list)
    since = rules.add_months(as_of, -CANCELLED_MONTHS)
    cancelled: dict[str, tuple] = {}
    with open(os.path.join(a.data, "data-download-revocation.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 11 or not p[0].strip().isdigit():
                continue
            e = p[0].strip()
            rd = pdate(p[9])
            if not rd:
                continue
            if e in bmf:
                rev[e].append((rd, pdate(p[10]), pdate(p[11]) if len(p) > 11 else None))
            elif e not in ga_regional:
                # Absent from every master file. The newest row for the EIN is the one that counts; a row older than the
                # cut-off is only kept long enough to lose to a newer one.
                posted = pdate(p[10])
                if (posted or rd) < since and e not in cancelled:
                    continue
                if e not in cancelled or rd > cancelled[e][0]:
                    cancelled[e] = (rd, posted, pdate(p[11]) if len(p) > 11 else None, p[1].strip(), p[4].strip(), p[5].strip(),
                                    p[6].strip()[:5], p[8].strip())
    cancelled = {e: c for e, c in cancelled.items() if c[2] is None and (c[1] or c[0]) >= since}
    # How many times each of those groups is on the list: a second cancellation closes the short route to backdating.
    times: collections.Counter = collections.Counter()
    with open(os.path.join(a.data, "data-download-revocation.txt"), encoding="utf-8", errors="replace") as f:
        for line in f:
            e = line.split("|", 1)[0].strip()
            if e in cancelled:
                times[e] += 1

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

    # Names shared by 20 or more groups under one group exemption are umbrella chapters (see rules.display_name). Only rows
    # with a group number can be one, so only those are counted.
    name_count: collections.Counter = collections.Counter()
    gi = KEEP.index("GROUP")
    for packed in bmf.values():
        p = packed.split(SEP)
        if p[gi] not in ("", "0000"):
            name_count[p[0] + SEP + p[gi]] += 1
    by_state: dict[str, list] = collections.defaultdict(list)
    reasons = collections.Counter()
    statuses = collections.Counter()
    all_states = collections.Counter()
    held = 0
    for e, packed in bmf.items():
        r = unpack(packed)
        was = loaded.get(int(e))
        if hold_period(was, max(filter(None, [rules.valid_period(r["TAX_PERIOD"]), rules.valid_period(ep.get(e, ""))]), default=None),
                       as_of, list_date):
            r["TAX_PERIOD"], held = str(was[0] or ""), held + 1
            ep.pop(e, None)
        st = r["STATE"].strip() or "XX"
        all_states[st] += 1
        s = rules.classify(
            filing_req=r["FILING_REQ_CD"], pf_filing_req=r["PF_FILING_REQ_CD"], tax_period=r["TAX_PERIOD"],
            ruling=r["RULING"], acct_pd=r["ACCT_PD"], revocations=rev.get(e, []), as_of=as_of, today=today,
            epostcard_period=ep.get(e, ""),
        )
        why = reason(r, s.status, s.rule) or ("kept" if int(e) in loaded else None)
        if not why:
            continue
        umbrella = r["GROUP"] not in ("", "0000") and name_count[r["NAME"] + SEP + r["GROUP"]] >= 20
        by_state[st].append((e, r, s, umbrella))
        reasons[why] += 1
        statuses[s.status] += 1

    os.makedirs(a.out, exist_ok=True)
    for old in os.listdir(a.out):
        if old.startswith("national-") and old.endswith(".sql"):
            os.remove(os.path.join(a.out, old))
    limit = a.max_mb * 1024 * 1024
    part, size, out, files = 0, 0, None, []

    def per(p):
        return rules.valid_period(p)

    def open_part():
        nonlocal part, size, out
        if out:
            out.close()
        part += 1
        size = 0
        path = os.path.join(a.out, f"national-{part}.sql")
        files.append(path)
        out = open(path, "w", encoding="utf-8", newline="\n")
        out.write("-- Generated by pipeline/build_national.py from public IRS files. Re-runnable; run the parts in any order.\n")
        out.write(f"-- Groups outside Georgia: school parent groups, booster clubs, youth leagues and every group close to its date. IRS files dated {as_of}.\n")

    def write(s: str):
        nonlocal size
        out.write(s)
        size += len(s.encode())

    states_out = []
    for st in sorted(by_state):
        rows = by_state[st]
        if out is None or size > limit:
            open_part()
        states_out.append({"state": st, "groups": len(rows), "in_irs_file": all_states[st]})
        for i in range(0, len(rows), 500):
            batch = []
            for e, r, s, u in rows[i:i + 500]:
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
            write(INSERT + ",\n".join(batch) + CONFLICT)
        rv = [(e, x) for e, _, _, _ in rows for x in rev.get(e, [])]
        for i in range(0, len(rv), 1000):
            write("insert into public.revocation (ein, revoked_on, posted_on, reinstated_on) values\n"
                  + ",\n".join(f"({int(e)}, {q(x[0])}, {q(x[1])}, {q(x[2])})" for e, x in rv[i:i + 1000])
                  + "\non conflict (ein, revoked_on) do nothing;\n")
        write("insert into public.state_load (state, scope, groups, in_irs_file, as_of) values "
              f"({q(st)}, 'part', {len(rows)}, {all_states[st]}, {q(as_of)}) on conflict (state) do update set scope = excluded.scope, "
              "groups = excluded.groups, in_irs_file = excluded.in_irs_file, as_of = excluded.as_of, loaded_at = now();\n")
    if check:
        # Georgia is loaded in full by build_seed.py; its row here keeps the coverage table whole.
        write("insert into public.state_load (state, scope, groups, in_irs_file, as_of) values "
              f"('GA', 'full', {check['eo_ga']}, {check['eo_ga']}, {q(as_of)}) on conflict (state) do update set scope = excluded.scope, "
              "groups = excluded.groups, in_irs_file = excluded.in_irs_file, as_of = excluded.as_of, loaded_at = now();\n")
    if out:
        out.close()

    # Groups the site holds that no master file lists any more. The made-up sample group is the site's own.
    left = sorted(set(loaded) - {int(e) for e in bmf} - {int(e) for e in ga_regional} - SAMPLE_EINS)
    left_path = os.path.join(a.out, "left.sql")
    if os.path.exists(left_path):
        os.remove(left_path)
    if left:
        with open(left_path, "w", encoding="utf-8", newline="\n") as lf:
            lf.write(f"-- Groups on the site that have left the IRS master files dated {as_of}. Run before the cancelled parts.\n")
            for i in range(0, len(left), 1000):
                lf.write("delete from public.org where ein in (" + ", ".join(map(str, left[i:i + 1000])) + ");\n")

    # The cancelled groups, Georgia's in a file of its own (the local stack loads that one), then the other states.
    for old in os.listdir(a.out):
        if old.startswith("cancelled-") and old.endswith(".sql"):
            os.remove(os.path.join(a.out, old))
    rows_c = []
    for e, (rd, posted, _reinst, name, city, state, zip5, kind) in cancelled.items():
        rows_c.append((
            state if re.fullmatch(r"[A-Z]{2}", state) else "", int(e), re.sub(r"\s+", " ", name), rules.nice_case(name),
            rules.nice_case(city) if city else None, zip5 if re.fullmatch(r"\d{5}", zip5) else None,
            int(kind) if kind.isdigit() else None, rd, posted, times[e],
        ))
    rows_c.sort(key=lambda x: (x[0], x[1]))
    c_states = collections.Counter(x[0] or "XX" for x in rows_c)

    def c_text(chunk):
        return CANCELLED_INSERT + ",\n".join(
            "(" + ", ".join(q(v) for v in (x[1], x[2], x[3], x[4], x[0] or None, x[5], x[6], x[7], x[8], x[9], today, 1)) + ")"
            for x in chunk) + CANCELLED_CONFLICT

    ga_rows = [x for x in rows_c if x[0] == "GA"]
    other_rows = [x for x in rows_c if x[0] != "GA"]
    parts_c = []
    if ga_rows:
        parts_c.append(("ga", [c_text(ga_rows[i:i + 1000]) for i in range(0, len(ga_rows), 1000)]))
    cur, cur_size, n_c = [], 0, 0
    for i in range(0, len(other_rows), 1000):
        t = c_text(other_rows[i:i + 1000])
        if cur and cur_size + len(t.encode()) > limit:
            n_c += 1
            parts_c.append((str(n_c), cur))
            cur, cur_size = [], 0
        cur.append(t)
        cur_size += len(t.encode())
    if cur:
        n_c += 1
        parts_c.append((str(n_c), cur))
    c_files = []
    for k, (label, texts) in enumerate(parts_c):
        path = os.path.join(a.out, f"cancelled-{label}.sql")
        with open(path, "w", encoding="utf-8", newline="\n") as cf:
            cf.write("-- Generated by pipeline/build_national.py from the IRS list of cancelled groups. Re-runnable; run the parts in order.\n")
            cf.write(f"-- Groups cancelled with no reinstatement date, posted since {since}, absent from the IRS master files dated {as_of}.\n")
            # A group that is back in the master file is loaded from it, so its row here goes.
            cf.write("delete from public.cancelled_group c using public.org o where o.ein = c.ein;\n")
            cf.writelines(texts)
            if k == len(parts_c) - 1:
                # The last part clears rows an earlier build wrote and this one no longer holds.
                cf.write(f"delete from public.cancelled_group where built_on < {q(today)};\n")
        c_files.append(path)

    summary = {
        "as_of": str(as_of), "groups": sum(reasons.values()), "states": len(by_state), "by_reason": dict(reasons),
        "by_status": dict(statuses), "outside_georgia_in_irs_files": sum(all_states.values()), "georgia_check": check, "left_the_files": len(left), "held_after_last_day": held,
        "parts": [{"file": os.path.basename(p), "bytes": os.path.getsize(p)} for p in files],
        "cancelled": {"groups": len(rows_c), "since": str(since), "georgia": c_states.get("GA", 0), "states": len(c_states),
                      "parts": [{"file": os.path.basename(p), "bytes": os.path.getsize(p)} for p in c_files]},
        "by_state": states_out,
    }
    if a.counts_json:
        with open(a.counts_json, "w", encoding="utf-8") as cj:
            json.dump(summary, cj, indent=2)
    print(json.dumps({k: v for k, v in summary.items() if k != "by_state"}, indent=2))


if __name__ == "__main__":
    main()
