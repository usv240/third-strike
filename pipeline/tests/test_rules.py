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
    # Six months after May 15, 2026 is Sunday, November 15, so the extended day is Monday the 16th.
    s = classify(tax_period="202212", filing_req="01")
    assert s.cancel_on == D(2026, 5, 15) and s.extended_last_day == D(2026, 11, 16)


def test_clear_and_one():
    assert classify(tax_period="202512").status == "clear"
    assert classify(tax_period="202412").status == "one"


def test_three_pending_has_no_file_by():
    s = classify(tax_period="202212")
    assert s.status == "three_pending" and s.file_by is None and s.visible == "Last day passed"


def test_two_recent_when_due_passed_after_file_date():
    s = classify(tax_period="202306", as_of=D(2026, 11, 1), today=D(2026, 12, 13))
    # due dates: 2024-11-15, 2025-11-15, 2026-11-15; two passed by as_of, third passed after
    assert s.status == "two_recent"


def test_last_day_is_still_the_answer_until_it_ends():
    # The third due date is Saturday, May 15, 2027, so the last day to file is Monday, May 17.
    for day in (D(2027, 5, 14), D(2027, 5, 15), D(2027, 5, 16), D(2027, 5, 17)):
        s = classify(tax_period="202312", acct_pd="12", as_of=D(2027, 4, 13), today=day)
        assert (s.status, s.next_due, s.file_by) == ("two", D(2027, 5, 15), D(2027, 5, 17)), day
    s = classify(tax_period="202312", acct_pd="12", as_of=D(2027, 4, 13), today=D(2027, 5, 18))
    assert (s.status, s.next_due, s.file_by) == ("two_recent", None, None)


def test_rule_b_never_filed():
    s = classify(ruling="202403", acct_pd="12")
    assert s.rule == "B" and s.due_dates[0] == D(2025, 5, 15)
    assert s.missing == 2 and s.cancel_on == D(2027, 5, 15)


def test_cancelled_group_that_has_filed_since_is_restored():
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


def test_a_unit_named_only_for_a_place_leads_with_the_parent():
    # Judge audit 17, D12: a record headed "California" for SKILLS USA INC tells a reader nothing.
    assert rules.display_name("SKILLS USA INC", "CALIFORNIA", True) == "Skills USA Inc, California"
    assert rules.display_name("SOCIETY OF GASTROENTEROLOGY NURSES AND ASSOCIATES INC", "MICHIGAN CHAPTER", True) == (
        "Society of Gastroenterology Nurses and Associates Inc, Michigan Chapter")
    assert rules.display_name("SKILLS USA INC", "0123 NEW YORK STATE ASSOCIATION", True) == "Skills USA Inc, New York State Association"
    # A unit with a name of its own is left alone, even when it starts with a state.
    assert rules.display_name("PTA GEORGIA CONGRESS", "GEORGIA AVENUE ELEMENTARY PTA", True) == "Georgia Avenue Elementary PTA"
    assert rules.display_name("PTA TEXAS CONGRESS", "WASHINGTON ELEMENTARY PTA", True) == "Washington Elementary PTA"
    assert rules.place_only("CALIFORNIA") and rules.place_only("District of Columbia") and not rules.place_only("OAK GROVE")
    # Not an umbrella group: the legal name is used as before.
    assert rules.display_name("CALIFORNIA", "CALIFORNIA", False) == "California"


def test_nice_case_keeps_spelled_out_letters_and_acronyms():
    # Judge audit 18, item 19: "S a M E Guam Post", "Mlk", "Pta-Ga".
    assert rules.nice_case("S A M E GUAM POST") == "S A M E Guam Post"
    assert rules.nice_case("MLK DAY OF SERVICE COMMITTEE") == "MLK Day of Service Committee"
    assert rules.nice_case("PTA-GA OAK GROVE") == "PTA-GA Oak Grove"
    assert rules.nice_case("A & A YOUTH SPORTS") == "A & A Youth Sports"
    # The small word "a" between two whole words stays small; hyphenated words keep their title case.
    assert rules.nice_case("ONCE UPON A TIME READING CLUB") == "Once Upon a Time Reading Club"
    assert rules.nice_case("WINSTON-SALEM BAND BOOSTERS") == "Winston-Salem Band Boosters"
    assert rules.nice_case("4-H CLUB OF COBB COUNTY") == "4-H Club of Cobb County"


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
    assert s.visible == "Last day passed"


def test_third_date_long_past_is_unclear():
    s = classify(tax_period="199212")            # third date in 1996, and the group is still in the IRS file
    assert s.status == "unclear" and s.missing == 3 and s.cancel_on == D(1996, 5, 15)
    assert s.file_by is None and s.next_due is None
    assert s.visible == "Check the IRS record"
    edge = classify(tax_period="202112")         # third date May 15, 2025: 572 days before the file date
    assert edge.status == "unclear"
    assert (D(2026, 12, 8) - D(2025, 12, 8)).days == rules.STALE_DAYS


# ---- A cancellation on the IRS list, on a group the master file still lists (judge audit 16)


def test_cancelled_then_approved_again_counts_from_the_approval():
    # A Georgia school PTO: last e-Postcard for the year ending June 2020, cancelled November 15, 2023, and a master
    # file approval month of April 2026. The IRS list of cancelled groups shows no reinstatement date.
    s = classify(epostcard_period="202006", acct_pd="06", ruling="202604",
                 revocations=[(D(2023, 11, 15), D(2024, 2, 12), None)])
    assert s.rule == "R" and s.revoked_on is None and s.reinstated_on == D(2023, 11, 15)
    # April 2026 falls in the tax year that ends June 2026. Its form was due November 15, 2026, before the file date.
    assert s.due_dates == (D(2026, 11, 15), D(2027, 11, 15), D(2028, 11, 15))
    assert s.status == "one" and s.missing == 1 and s.file_by == D(2027, 11, 15)
    assert s.visible == "1 year missing"


def test_approval_between_the_cancellation_and_its_posting_also_counts():
    s = classify(tax_period="202012", acct_pd="12", ruling="202409",
                 revocations=[(D(2024, 5, 15), D(2025, 2, 10), None)])
    assert s.rule == "R" and s.due_dates[0] == D(2025, 5, 15)


def test_cancelled_and_still_listed_is_a_record_to_check():
    # No reinstatement date, no later form, and an approval month older than the cancellation.
    for posted in (D(2023, 8, 1), D(2026, 7, 14), D(2026, 11, 11)):
        s = classify(tax_period="202012", ruling="201608", revocations=[(D(2025, 5, 15), posted, None)])
        assert s.status == "unclear" and s.visible == "Check the IRS record"
        assert s.revoked_on == D(2025, 5, 15) and s.reinstated_on is None and s.missing == 3
        assert s.rule is None and s.file_by is None and s.next_due is None and s.cancel_on is None
    # An approval in the month of the cancellation is not later than it.
    s = classify(tax_period="202012", ruling="202505", revocations=[(D(2025, 5, 15), D(2025, 8, 12), None)])
    assert s.status == "unclear"
    # A group with no yearly form to file reads the same way: the cancellation on the list is the open question.
    s = classify(filing_req="06", ruling="201608", revocations=[(D(2019, 5, 15), D(2019, 8, 21), None)])
    assert s.status == "unclear" and s.revoked_on == D(2019, 5, 15)


def test_no_row_in_the_master_file_reads_as_cancelled():
    for kw in (dict(tax_period="202012"), dict(tax_period="202012", ruling="202604"), dict(filing_req="00")):
        s = classify(revocations=[(D(2025, 5, 15), D(2025, 11, 1), None)], **kw)
        assert s.status not in ("revoked", "revoked_window")


def test_approval_month_before_1990_is_read():
    # A chapter under a parent's group exemption approved in March 1970, with no form on record.
    s = classify(filing_req="01", ruling="197003", acct_pd="06")
    assert s.rule == "B" and s.due_dates == (D(1970, 11, 15), D(1971, 11, 15), D(1972, 11, 15))
    assert s.status == "unclear" and s.missing == 3 and s.cancel_on == D(1972, 11, 15)
    assert rules.valid_ruling("197003") == 197003 and rules.valid_ruling("189912") is None
    assert rules.valid_ruling("000000") is None and rules.valid_ruling("") is None
    # A tax period keeps its own floor: the IRS files hold no form older than 1990.
    assert rules.valid_period("197003") is None


def test_no_form_and_no_approval_month_is_a_record_to_check():
    s = classify(ruling="", acct_pd="12")
    assert s.status == "unclear" and s.rule is None and s.missing == 0
    assert s.cancel_on is None and s.file_by is None and s.revoked_on is None
    s = classify(ruling="202403", acct_pd="")
    assert s.status == "unclear" and s.cancel_on is None


def test_new_group_always_carries_its_first_date():
    s = classify(ruling="202607", acct_pd="12")
    assert s.status == "new" and s.file_by == D(2027, 5, 17) and s.cancel_on == D(2029, 5, 15)


def test_cancelled_window_runs_from_the_posting_day():
    # Cancelled May 15, 2025 and posted January 13, 2026: 15 months from the posting is April 13, 2027.
    assert rules.cancelled_window_end(D(2025, 5, 15), D(2026, 1, 13)) == D(2027, 4, 13)
    assert rules.cancelled_window_end(D(2025, 5, 15), None) == D(2026, 8, 15)
    assert rules.cancelled_window_end(D(2025, 11, 30), D(2025, 11, 30)) == D(2027, 2, 28)
    # A leap year keeps its last day, the way the database counts the same 15 months.
    assert rules.cancelled_window_end(D(2022, 11, 30), D(2022, 11, 30)) == D(2024, 2, 29)
