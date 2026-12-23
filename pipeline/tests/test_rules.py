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


# ---- Rule R and the "unclear" status (judge audit 15)


def test_reinstated_group_counts_from_the_approval_tax_year():
    # Cancelled November 15, 2021 (tax year ends in June), reinstated September 15, 2026 with a 2026 ruling letter.
    s = classify(tax_period="201806", acct_pd="06", ruling="202609",
                 revocations=[(D(2021, 11, 15), D(2022, 3, 14), D(2026, 9, 15))])
    assert s.rule == "R" and s.status == "reinstated" and s.missing == 0
    # September 2026 falls in the tax year that ends June 2027; its form is due November 15, 2027.
    assert s.due_dates == (D(2027, 11, 15), D(2028, 11, 15), D(2029, 11, 15))
    assert s.file_by == D(2027, 11, 15) and s.cancel_on == D(2029, 11, 15)
    assert s.reinstated_on == D(2026, 9, 15) and s.visible == "All good"


def test_rev_proc_2014_11_example():
    # Section 9.01: calendar year, letter dated September 1, 2013: the forms for 2013, 2014 and 2015 are the new count.
    s = classify(tax_period="200812", acct_pd="12", ruling="201309", as_of=D(2014, 1, 10), today=D(2014, 1, 12),
                 revocations=[(D(2012, 5, 15), D(2012, 8, 1), D(2012, 5, 15))])
    assert s.rule == "R"
    assert s.due_dates == (D(2014, 5, 15), D(2015, 5, 15), D(2016, 5, 15))
    assert s.cancel_on == D(2016, 5, 15)


def test_retroactive_reinstatement_uses_the_ruling_month():
    # The effective date reaches back to the cancellation; the ruling month says when the IRS approved it.
    s = classify(tax_period="201012", acct_pd="12", ruling="202604",
                 revocations=[(D(2014, 5, 15), D(2014, 9, 1), D(2014, 5, 15))])
    assert s.rule == "R" and s.due_dates[0] == D(2027, 5, 15) and s.status == "reinstated"


def test_reinstated_group_that_has_filed_since_is_counted_from_its_filings():
    s = classify(tax_period="202412", acct_pd="12", ruling="202403",
                 revocations=[(D(2021, 5, 15), D(2021, 9, 1), D(2024, 3, 10))])
    assert s.rule == "A" and s.due_dates[0] == D(2026, 5, 15)


def test_reinstated_group_can_miss_years_again():
    s = classify(tax_period="201512", acct_pd="12", ruling="202202",
                 revocations=[(D(2019, 5, 15), D(2019, 9, 1), D(2022, 2, 1))])
    # New count: forms for 2022, 2023 and 2024, due May 2023, 2024 and 2025. All three have passed by December 2026.
    assert s.rule == "R" and s.missing == 3 and s.cancel_on == D(2025, 5, 15)
    assert s.status == "unclear" and s.file_by is None


def test_third_date_within_a_year_is_still_pending():
    s = classify(tax_period="202212")            # due May 2024, 2025, 2026
    assert s.status == "three_pending" and s.cancel_on == D(2026, 5, 15)
    assert s.visible == "Cancelled"


def test_third_date_long_past_is_unclear():
    s = classify(tax_period="199212")            # third date in 1996, and the group is still in the IRS file
    assert s.status == "unclear" and s.missing == 3 and s.cancel_on == D(1996, 5, 15)
    assert s.file_by is None and s.next_due is None
    assert s.visible == "Check the IRS record"
    edge = classify(tax_period="202112")         # third date May 15, 2025: 572 days before the file date
    assert edge.status == "unclear"
    assert (D(2026, 12, 8) - D(2025, 12, 8)).days == rules.STALE_DAYS
