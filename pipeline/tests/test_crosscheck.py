import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "analysis"))
from crosscheck_propublica import classify  # noqa: E402


def body(tax_period, returns=(), scanned=()):
    return {
        "organization": {"tax_period": tax_period, "data_source": "current_2026_11_19"},
        "filings_with_data": [{"tax_prd": p} for p in returns],
        "filings_without_data": [{"tax_prd": p} for p in scanned],
    }


def test_the_same_master_file_period_and_latest_return_agree():
    c = classify({"latest_period": "202312"}, body("2023-12-01", [202312, 202212]))
    assert (c["bmf"], c["returns"], c["bmf_gap_years"]) == ("agree", "agree", None)


def test_a_newer_return_there_is_flagged_even_when_only_a_scan_lists_it():
    c = classify({"latest_period": "202406"}, body("2024-06-01", [202406], [202412]))
    assert (c["returns"], c["pp_newest_return"]) == ("newer_there", 202412)


def test_an_older_copy_of_the_master_file_and_slower_return_data_are_told_apart():
    c = classify({"latest_period": "202512"}, body("2024-12-01", [202312]))
    assert (c["bmf"], c["bmf_gap_years"], c["returns"]) == ("ours_newer", 1, "older_there")


def test_no_returns_and_not_listed():
    assert classify({"latest_period": ""}, body(None))["returns"] == "no_returns"
    assert classify({"latest_period": ""}, body(None, [], [202212]))["returns"] == "newer_there"
    assert classify({"latest_period": "202312"}, {"not_found": True})["bmf"] == "not_listed"
