"""Third Strike rule engine: pure functions, no I/O.

A group that must file a yearly return loses its tax-exempt status automatically
when three consecutive yearly returns are missing (IRC 6033(j)). The return is due
on the 15th day of the 5th month after the end of the group's tax year.

Rule A: a group that has filed before. Due dates follow its latest tax period.
Rule B: a group with no filing on record. Due dates follow its ruling month and
accounting period.
Rule R: a group reinstated after a cancellation, with no filing on record for the tax
year of the reinstatement or later. The count of three years starts again with the tax
year in which the IRS approved the reinstatement (Rev. Proc. 2014-11, section 9.01).
An approval month in the master file later than the cancellation is such an approval,
whether or not the IRS list of cancelled groups shows a reinstatement date yet.

Three kinds of record are reported as "unclear", a record to check, because the IRS
files do not settle them:
- A third due date that passed more than STALE_DAYS before the IRS file date, on a group
  the IRS file still lists. The IRS posts nine cancellations in ten within 271 days of
  that date, so the record is more likely behind than the group about to be cancelled
  (many such groups file through a parent organisation).
- A cancellation on the IRS list with no reinstatement date, no later form and no later
  approval month, on a group the master file still lists. The master file holds only
  groups the IRS treats as exempt, so its two lists disagree and nothing in them dates a
  new count. Twelve such groups looked up on the IRS search on December 24, 2026 were
  all on its list of groups eligible for deductible gifts.
- No form on record and no approval month, so there is no date to count from.

Every row this engine sees is in the IRS master file, so none of them reads as cancelled.
A group on the IRS list of cancelled groups that has left the master file is loaded from
that list (see cancelled_window_end and build_national.py).
"""
from __future__ import annotations

import calendar
import datetime as dt
import re
from dataclasses import dataclass
from functools import lru_cache

# ---------------------------------------------------------------- dates


def due_date(year: int, period_end_month: int) -> dt.date:
    """15th day of the 5th month after a tax year ending in (year, month)."""
    m = period_end_month + 5
    y = year
    if m > 12:
        y, m = y + 1, m - 12
    return dt.date(y, m, 15)


def due_after_period(period: int, k: int) -> dt.date:
    """Due date of the return for the tax year k years after `period` (YYYYMM)."""
    return due_date(period // 100 + k, period % 100)


def _nth_weekday(year: int, month: int, weekday: int, n: int) -> dt.date:
    d = dt.date(year, month, 1)
    d += dt.timedelta(days=(weekday - d.weekday()) % 7)
    return d + dt.timedelta(weeks=n - 1)


def _last_weekday(year: int, month: int, weekday: int) -> dt.date:
    d = dt.date(year, month + 1, 1) - dt.timedelta(days=1) if month < 12 else dt.date(year, 12, 31)
    return d - dt.timedelta(days=(d.weekday() - weekday) % 7)


def _observed(d: dt.date) -> dt.date:
    if d.weekday() == 5:
        return d - dt.timedelta(days=1)
    if d.weekday() == 6:
        return d + dt.timedelta(days=1)
    return d


@lru_cache(maxsize=64)
def federal_holidays(year: int) -> frozenset[dt.date]:
    """US federal legal holidays (observed dates) for one year."""
    days = {
        _observed(dt.date(year, 1, 1)),
        _nth_weekday(year, 1, 0, 3),   # Martin Luther King Jr. Day
        _nth_weekday(year, 2, 0, 3),   # Washington's Birthday
        _last_weekday(year, 5, 0),     # Memorial Day
        _observed(dt.date(year, 6, 19)),
        _observed(dt.date(year, 7, 4)),
        _nth_weekday(year, 9, 0, 1),   # Labor Day
        _nth_weekday(year, 10, 0, 2),  # Columbus Day
        _observed(dt.date(year, 11, 11)),
        _nth_weekday(year, 11, 3, 4),  # Thanksgiving
        _observed(dt.date(year, 12, 25)),
    }
    # New Year's Day of the next year observed on Dec 31 of this year
    nxt = _observed(dt.date(year + 1, 1, 1))
    if nxt.year == year:
        days.add(nxt)
    return frozenset(days)


def business_day_on_or_after(d: dt.date) -> dt.date:
    """A deadline on a Saturday, Sunday or legal holiday moves to the next business day (IRC 7503)."""
    while d.weekday() >= 5 or d in federal_holidays(d.year):
        d += dt.timedelta(days=1)
    return d


def add_months(d: dt.date, months: int) -> dt.date:
    """The same day of the month `months` later, or the last day of that month when it is shorter (as Postgres counts)."""
    m = d.month - 1 + months
    y = d.year + m // 12
    m = m % 12 + 1
    return dt.date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


# ---------------------------------------------------------------- inputs


def valid_period(p: str | int | None) -> int | None:
    s = str(p or "").strip()
    if len(s) == 6 and s.isdigit() and 1990 <= int(s[:4]) <= 2030 and 1 <= int(s[4:]) <= 12:
        return int(s)
    return None


def valid_ruling(p: str | int | None) -> int | None:
    """An approval month from the IRS master file (YYYYMM). Group exemptions go back to the 1930s, so the floor is 1900."""
    s = str(p or "").strip()
    if len(s) == 6 and s.isdigit() and 1900 <= int(s[:4]) <= 2030 and 1 <= int(s[4:]) <= 12:
        return int(s)
    return None


def cancelled_window_end(revoked_on: dt.date, posted_on: dt.date | None) -> dt.date:
    """The last day to ask for backdating inside 15 months (Rev. Proc. 2014-11, sections 4.01 and 5.01).

    The procedure counts from the later of the IRS revocation letter and the day the IRS posted the group on its list of
    cancelled groups. The posting day is the one in the IRS files, so the count here runs from it.
    """
    return add_months(max(revoked_on, posted_on or revoked_on), 15)


def must_file(filing_req: str, pf_filing_req: str) -> bool:
    return filing_req.strip() in ("01", "02") or pf_filing_req.strip() not in ("0", "00", "")


def extension_possible(filing_req: str, pf_filing_req: str) -> bool:
    """Form 990, 990-EZ and 990-PF can be extended six months with Form 8868; the 990-N cannot."""
    return filing_req.strip() == "01" or pf_filing_req.strip() not in ("0", "00", "")


# ---------------------------------------------------------------- names

_ACRONYMS = {
    "PTA", "PTO", "PTSA", "PTC", "LL", "FFA", "USBC", "NAACP", "YMCA", "YWCA", "VFW", "AMVETS", "II", "III", "IV",
    "USA", "US", "GA", "NCNW", "FBLA", "HOSA", "DECA", "JROTC", "ROTC", "AARP", "4H", "4-H", "BPOE", "IBEW",
    "LLC", "CPI", "AME", "CME", "HBCU", "STEM", "NFL", "NBA", "AAU", "YFL", "MLK",
}
_SMALL = {"of", "and", "the", "for", "in", "on", "at", "to", "a", "an", "by"}


def _letter(w: str) -> bool:
    """One letter standing alone ("S", "A.") or an ampersand: part of a spelled-out name such as "S A M E" or "A & A"."""
    return bool(re.fullmatch(r"[A-Za-z]\.?|&", w))


def _hyphen_part(p: str) -> str:
    return p.upper() if re.sub(r"[^A-Za-z0-9&']", "", p).upper() in _ACRONYMS else p[:1].upper() + p[1:].lower()


def nice_case(s: str) -> str:
    """IRS names are upper case. Title case them, keeping acronyms and small words."""
    words = re.sub(r"\s+", " ", s.strip()).split(" ")
    out = []
    for i, w in enumerate(words):
        core = re.sub(r"[^A-Za-z0-9&\-']", "", w).upper()
        beside_a_letter = (i > 0 and _letter(words[i - 1])) or (i + 1 < len(words) and _letter(words[i + 1]))
        if core in _ACRONYMS:
            out.append(w.upper())
        elif re.fullmatch(r"[A-Za-z]\.?", w) and beside_a_letter:
            out.append(w.upper())   # "S A M E GUAM POST" stays "S A M E", not "S a M E"
        elif i > 0 and core.lower() in _SMALL:
            out.append(w.lower())
        elif core in ("INC", "CORP", "CO", "LTD"):
            out.append(w.capitalize())
        else:
            out.append("-".join(_hyphen_part(p) for p in w.split("-")))   # "PTA-GA" keeps both parts
    return " ".join(out)


def unit_name(sort_name: str) -> str:
    """Strip the leading numeric code some umbrella groups put in the sort name ("3100507 WARNER ROBINS AMERICAN LL")."""
    s = re.sub(r"^\s*[A-Z]{0,3}\d{2,}[A-Z]?\s+", "", sort_name.strip())
    return s.strip()


_STATE_NAMES = {
    "ALABAMA", "ALASKA", "ARIZONA", "ARKANSAS", "CALIFORNIA", "COLORADO", "CONNECTICUT", "DELAWARE", "DISTRICT OF COLUMBIA",
    "FLORIDA", "GEORGIA", "HAWAII", "IDAHO", "ILLINOIS", "INDIANA", "IOWA", "KANSAS", "KENTUCKY", "LOUISIANA", "MAINE",
    "MARYLAND", "MASSACHUSETTS", "MICHIGAN", "MINNESOTA", "MISSISSIPPI", "MISSOURI", "MONTANA", "NEBRASKA", "NEVADA",
    "NEW HAMPSHIRE", "NEW JERSEY", "NEW MEXICO", "NEW YORK", "NORTH CAROLINA", "NORTH DAKOTA", "OHIO", "OKLAHOMA", "OREGON",
    "PENNSYLVANIA", "PUERTO RICO", "RHODE ISLAND", "SOUTH CAROLINA", "SOUTH DAKOTA", "TENNESSEE", "TEXAS", "UTAH", "VERMONT",
    "VIRGINIA", "WASHINGTON", "WEST VIRGINIA", "WISCONSIN", "WYOMING",
}
_PLACE_WORDS = r"(?: (?:STATE|CHAPTER|SECTION|DIVISION|DISTRICT|REGION|AFFILIATE|ASSOCIATION|ASSN))*"


def place_only(unit: str) -> bool:
    """A unit name that is only a state, with or without words such as "Chapter": "CALIFORNIA", "MICHIGAN CHAPTER".
    On its own it tells a reader nothing, so the parent's name has to lead."""
    u = re.sub(r"\s+", " ", re.sub(r"[^A-Z ]", " ", unit.upper())).strip()
    return any(re.fullmatch(re.escape(st) + _PLACE_WORDS, u) for st in _STATE_NAMES)


def display_name(name: str, sort_name: str, umbrella: bool) -> str:
    """Local units of a state or national group are listed under the parent's name; show the unit's own name.
    When the unit's name is only a place ("CALIFORNIA" under SKILLS USA INC), lead with the parent's name."""
    if umbrella and sort_name.strip():
        u = unit_name(sort_name)
        if u and place_only(u):
            return f"{nice_case(name)}, {nice_case(u)}"
        if u and not re.fullmatch(r"[A-Z]+ [A-Z]\.? ?[A-Z]+( JR| SR)?( SOLE MBR)?", u):
            return nice_case(u)
    return nice_case(name)


# ---------------------------------------------------------------- status


@dataclass(frozen=True)
class Status:
    rule: str | None            # "A", "B", "R" or None
    status: str                 # internal code (technical design section 3.3)
    visible: str                # the status a visitor reads (VISIBLE)
    missing: int
    next_due: dt.date | None
    file_by: dt.date | None     # business-day-adjusted date to file by
    cancel_on: dt.date | None   # legal date the third missing year triggers cancellation
    extended_last_day: dt.date | None
    revoked_on: dt.date | None
    reinstated_on: dt.date | None
    due_dates: tuple[dt.date, ...]


# A third due date older than this, on a group still in the IRS file, reads as a record to check, not a pending cancellation.
STALE_DAYS = 365


def restart_year(reinstated: dt.date | None, ruling: int | None, acct_pd: int | None, latest: int | None) -> int | None:
    """The year the first tax year of a new count ends in, for a reinstated group, or None when Rule R does not apply.

    The count starts again with the tax year in which the IRS approved the reinstatement. The IRS file gives two dates:
    the day the reinstatement took effect (which can reach back to the cancellation) and the month of the new ruling
    letter. The later of the two is the approval month. A filing on record for that tax year or a later one means the
    group is counted from its filings again (Rule A).
    """
    if reinstated is None or acct_pd is None:
        return None
    ym = max(reinstated.year * 100 + reinstated.month, ruling or 0)
    y, m = divmod(ym, 100)
    fy = y if acct_pd >= m else y + 1
    if latest is not None and latest >= fy * 100 + acct_pd:
        return None
    return fy


VISIBLE = {
    "not_required": "No yearly form needed",
    "new": "All good",
    "clear": "All good",
    "reinstated": "All good",
    "one": "1 year missing",
    "two": "2 years missing",
    "two_recent": "2 years missing",
    "three_pending": "Last day passed",
    "unclear": "Check the IRS record",
    # The two below belong to groups loaded from the IRS list of cancelled groups; classify() never returns them.
    "revoked": "Cancelled",
    "revoked_window": "Cancelled",
}


def classify(
    *,
    filing_req: str,
    pf_filing_req: str,
    tax_period: str,
    ruling: str,
    acct_pd: str,
    revocations: list[tuple[dt.date, dt.date | None, dt.date | None]],
    as_of: dt.date,
    today: dt.date,
    epostcard_period: str = "",
) -> Status:
    """Classify one group.

    revocations: (revoked_on, posted_on, reinstated_on) rows from the IRS revocation list.
    as_of: the date of the IRS files. today: the date the page is built.
    epostcard_period: the latest tax period end in the e-Postcard file (YYYYMM), which can be newer than the master file.
    """
    ext = extension_possible(filing_req, pf_filing_req)
    latest = max(filter(None, [valid_period(tax_period), valid_period(epostcard_period)]), default=None)
    r = valid_ruling(ruling)
    a = acct_pd.strip()
    ap = int(a) if a.isdigit() and 1 <= int(a) <= 12 else None

    # Latest cancellation on the IRS list, and what the files show since: a reinstatement date, a form for a later tax
    # year, or an approval month in the master file later than the cancellation.
    rev = max(revocations, key=lambda x: x[0]) if revocations else None
    reinstated = None
    if rev:
        revoked_on, _posted_on, reinstated_on = rev
        filed_since = latest is not None and due_after_period(latest, 0) > revoked_on
        approved_since = r is not None and r > revoked_on.year * 100 + revoked_on.month
        if reinstated_on or filed_since or approved_since:
            reinstated = reinstated_on or revoked_on
        else:
            # The master file lists the group as exempt and the list of cancelled groups shows no reinstatement: the two
            # IRS records disagree, and nothing in them dates a new count.
            return Status(None, "unclear", VISIBLE["unclear"], 3, None, None, None, None, revoked_on, None, ())

    if not must_file(filing_req, pf_filing_req):
        return Status(None, "not_required", VISIBLE["not_required"], 0, None, None, None, None, None, None, ())

    restart = restart_year(reinstated, r, ap, latest)
    if restart is not None:
        rule = "R"
        dues = tuple(due_date(restart + k, ap) for k in (0, 1, 2))
    elif latest is not None:
        rule = "A"
        dues = tuple(due_after_period(latest, k) for k in (1, 2, 3))
    else:
        if r is None or ap is None:
            # No form on record and no approval month: there is no date to count from.
            return Status(None, "unclear", VISIBLE["unclear"], 0, None, None, None, None, None, None, ())
        rule = "B"
        y, m = r // 100, r % 100
        fy = y if ap >= m else y + 1
        dues = tuple(due_date(fy + k, ap) for k in (0, 1, 2))

    missing = sum(1 for d in dues if d <= as_of)
    # A form can still go in until its last day ends, and a weekend or holiday moves that day (IRC 7503). So a due date
    # has passed only once its last day is before the build day. lib/today.ts moves a loaded group on the same way.
    passed_since_file = [d for d in dues if as_of < d and business_day_on_or_after(d) < today]
    next_due = next((d for d in dues if d > as_of and business_day_on_or_after(d) >= today), None)
    cancel_on = dues[2]
    # With Form 8868 the third form has six more months, and that day moves to the next business day like any other.
    extended = business_day_on_or_after(add_months(cancel_on, 6)) if ext else None

    if missing == 0:
        code = "reinstated" if reinstated else ("new" if rule == "B" else "clear")
        nd = next_due or dues[0]
        return Status(rule, code, VISIBLE[code], 0, nd, business_day_on_or_after(nd), cancel_on, extended, None, reinstated, dues)
    if missing == 1:
        code = "one"
    elif missing == 2:
        code = "two_recent" if passed_since_file else "two"
    else:
        code = "three_pending" if (as_of - cancel_on).days <= STALE_DAYS else "unclear"
    file_by = business_day_on_or_after(next_due) if next_due and missing < 3 else None
    return Status(rule, code, VISIBLE[code], missing, next_due, file_by, cancel_on, extended, None, reinstated, dues)
