import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from irs_watch import compare_national, national_passed  # noqa: E402


def built(by_state, same=True):
    return {"groups": sum(n for _, n in by_state), "by_status": {"two": 1}, "georgia_check": {"same": same},
            "by_state": [{"state": s, "groups": n} for s, n in by_state]}


def coverage(by_state):
    rows = [{"state": "GA", "scope": "full", "groups": 63315}]
    return {"states": rows + [{"state": s, "scope": "part", "groups": n} for s, n in by_state]}


def test_a_close_rebuild_passes_and_lists_each_state_that_moves():
    n = compare_national(built([("CA", 1010), ("WY", 50), ("XX", 3)]), coverage([("CA", 1000), ("WY", 50), ("XX", 3)]))
    assert n["change_by_state"] == {"CA": 10}
    assert n["live_groups"] == 1053 and n["states"] == 3
    assert n["georgia_gate"] and n["total_gate"] and n["state_gate"] and national_passed(n)


def test_a_state_that_drops_out_or_a_large_swing_fails():
    gone = compare_national(built([("CA", 1000)]), coverage([("CA", 1000), ("WY", 50)]))
    assert gone["gone_states"] == ["WY"] and not gone["state_gate"] and not national_passed(gone)
    swing = compare_national(built([("CA", 1200)]), coverage([("CA", 1000)]))
    assert not swing["total_gate"] and not national_passed(swing)


def test_georgia_rows_must_match_and_a_missing_live_load_never_passes():
    assert not compare_national(built([("CA", 1000)], same=False), coverage([("CA", 1000)]))["georgia_gate"]
    blind = compare_national(built([("CA", 1000)]), None)
    assert blind["live_groups"] is None and not national_passed(blind)
    assert national_passed(None)
