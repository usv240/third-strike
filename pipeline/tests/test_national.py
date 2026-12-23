import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from build_national import reason  # noqa: E402


def row(name, ntee="", sort=""):
    return {"NAME": name, "SORT_NAME": sort, "NTEE_CD": ntee}


def test_school_groups_by_code_or_name():
    assert reason(row("ANYTOWN ELEMENTARY", ntee="B94"), "clear") == "school"
    assert reason(row("CALIFORNIA STATE PTA", sort="OAK HILL PTA"), "clear") == "school"
    assert reason(row("RIVERSIDE HIGH SCHOOL BAND BOOSTERS INC"), "one") == "school"
    assert reason(row("PROJECT GRADUATION OF SPRINGFIELD"), "clear") == "school"


def test_youth_leagues_by_name_or_sport_code():
    assert reason(row("NORTH SIDE LITTLE LEAGUE INC"), "clear") == "youth"
    assert reason(row("METRO YOUTH SOCCER CLUB", ntee="N64"), "clear") == "youth"
    # A sport word outside the sports and youth codes is not enough on its own.
    assert reason(row("BASEBALL HISTORY SOCIETY", ntee="A54"), "clear") is None


def test_every_other_group_only_when_close_to_its_date():
    for status in ("two", "two_recent", "three_pending", "unclear", "revoked_window"):
        assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), status) == "urgent"
    for status in ("clear", "one", "new", "reinstated", "not_required", "revoked"):
        assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), status) is None


def test_a_reinstated_group_on_a_new_count_keeps_its_page():
    assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), "reinstated", "R") == "reinstated"
    assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), "one", "R") == "reinstated"
    assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), "reinstated", "A") is None
