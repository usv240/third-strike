import datetime as dt
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import rules  # noqa: E402

D = dt.date


def test_due_date_wraps_year():
    assert rules.due_date(2023, 12) == D(2024, 5, 15)
    assert rules.due_date(2023, 6) == D(2023, 11, 15)


def test_business_day_weekend_and_holiday():
    assert rules.business_day_on_or_after(D(2027, 5, 15)) == D(2027, 5, 17)   # Saturday
    assert rules.business_day_on_or_after(D(2027, 1, 18)) == D(2027, 1, 19)   # MLK Day 2027
    assert rules.business_day_on_or_after(D(2026, 12, 15)) == D(2026, 12, 15)


def classify(**kw):
    base = dict(filing_req="02", pf_filing_req="0", tax_period="", ruling="", acct_pd="12",
                revocations=[], as_of=D(2026, 12, 8), today=D(2026, 12, 13))
    base.update(kw)
    return rules.classify(**base)


def test_sample_group_two_missing():
    s = classify(tax_period="202312")
    assert s.rule == "A" and s.status == "two" and s.missing == 2
    assert s.cancel_on == D(2027, 5, 15)
    assert s.file_by == D(2027, 5, 17)
    assert s.visible == "2 years missing"
    assert s.extended_last_day is None


def test_longer_form_gets_extended_date():
    s = classify(tax_period="202312", filing_req="01")
    assert s.extended_last_day == D(2027, 11, 15)


def test_clear_and_one():
    assert classify(tax_period="202512").status == "clear"
    assert classify(tax_period="202412").status == "one"


def test_three_pending_has_no_file_by():
    s = classify(tax_period="202212")
    assert s.status == "three_pending" and s.file_by is None and s.visible == "Cancelled"


def test_two_recent_when_due_passed_after_file_date():
    s = classify(tax_period="202306", as_of=D(2026, 11, 1), today=D(2026, 12, 13))
    # due dates: 2024-11-15, 2025-11-15, 2026-11-15; two passed by as_of, third passed after
    assert s.status == "two_recent"


def test_rule_b_never_filed():
    s = classify(ruling="202403", acct_pd="12")
    assert s.rule == "B" and s.due_dates[0] == D(2025, 5, 15)
    assert s.missing == 2 and s.cancel_on == D(2027, 5, 15)


def test_revoked_window_and_reinstated():
    s = classify(tax_period="202012", revocations=[(D(2025, 5, 15), D(2025, 11, 1), None)])
    assert s.status == "revoked_window"  # posted Nov 1, 2025: window open to Feb 1, 2027
    s = classify(tax_period="202012", revocations=[(D(2023, 5, 15), D(2023, 8, 1), None)])
    assert s.status == "revoked"
    s = classify(tax_period="202512", revocations=[(D(2023, 5, 15), D(2023, 8, 1), None)])
    assert s.status == "reinstated" and s.visible == "All good"


def test_not_required():
    assert classify(filing_req="00", pf_filing_req="0", tax_period="202312").status == "not_required"


def test_epostcard_newer_than_master_file_wins():
    assert classify(tax_period="202212", epostcard_period="202512").status == "clear"


def test_display_name_for_umbrella_units():
    assert rules.display_name("LITTLE LEAGUE BASEBALL INC", "3100507 WARNER ROBINS AMERICAN LL", True) == "Warner Robins American LL"
    assert rules.display_name("PTA GEORGIA CONGRESS", "OAK GROVE ELEMENTARY PTA", True) == "Oak Grove Elementary PTA"
    assert rules.display_name("MAPLE RIDGE BAND BOOSTERS INC", "", False) == "Maple Ridge Band Boosters Inc"
