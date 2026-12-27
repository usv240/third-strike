import datetime as dt
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from build_national import reason  # noqa: E402
from build_seed import hold_period  # noqa: E402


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
    for status in ("two", "two_recent", "three_pending", "unclear"):
        assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), status) == "urgent"
    for status in ("clear", "one", "new", "reinstated", "not_required"):
        assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), status) is None


def test_a_reinstated_group_on_a_new_count_keeps_its_page():
    assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), "reinstated", "R") == "reinstated"
    assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), "one", "R") == "reinstated"
    assert reason(row("FRIENDS OF THE LIBRARY", ntee="B70"), "reinstated", "A") is None


HEAD = ("EIN,NAME,ICO,STREET,CITY,STATE,ZIP,GROUP,SUBSECTION,AFFILIATION,CLASSIFICATION,RULING,DEDUCTIBILITY,FOUNDATION,ACTIVITY,ORGANIZATION,"
        "STATUS,TAX_PERIOD,ASSET_CD,INCOME_CD,FILING_REQ_CD,PF_FILING_REQ_CD,ACCT_PD,ASSET_AMT,INCOME_AMT,REVENUE_AMT,NTEE_CD,SORT_NAME")


def master_row(ein, name, period):
    v = dict.fromkeys(HEAD.split(","), "")
    v.update(EIN=ein, NAME=name, CITY="SALEM", STATE="OR", ZIP="97301", GROUP="0000", SUBSECTION="03", RULING="201001", TAX_PERIOD=period,
             FILING_REQ_CD="02", PF_FILING_REQ_CD="0", ACCT_PD="12", NTEE_CD="B70")
    return ",".join(v.values())


def build(tmp_path, *extra):
    out = tmp_path / "out"
    script = os.path.join(os.path.dirname(__file__), "..", "build_national.py")
    subprocess.run([sys.executable, script, "--bmf", str(tmp_path), "--data", str(tmp_path), "--as-of", "2026-12-08", "--today", "2026-12-27",
                    "--out", str(out), "--counts-json", str(tmp_path / "c.json"), *extra], check=True, capture_output=True)
    return "".join(p.read_text(encoding="utf-8") for p in sorted(out.glob("*.sql"))), json.loads((tmp_path / "c.json").read_text())


def test_a_group_on_the_site_that_files_gets_its_new_answer(tmp_path):
    """One group filed since the last load, one is still two years behind, and one has left the master files."""
    (tmp_path / "eo1.csv").write_text("\n".join([HEAD, master_row("911111111", "FRIENDS OF THE LIBRARY", "202312"),
                                                 master_row("922222222", "FRIENDS OF THE PARK", "202312")]) + "\n")
    for i in (2, 3, 4):
        (tmp_path / f"eo{i}.csv").write_text(HEAD + "\n")
    (tmp_path / "data-download-revocation.txt").write_text("")
    (tmp_path / "data-download-epostcard.txt").write_text(
        "911111111|2025|FRIENDS OF THE LIBRARY|T|F|01-01-2025|12-31-2025|||\n")

    # A first load would leave the group that filed out: it is close to no date.
    sql, counts = build(tmp_path)
    assert "(911111111," not in sql and "(922222222," in sql and counts["by_status"] == {"two": 1}

    # A later load must carry it, so its page moves from "two missing years" to its new answer.
    loaded = tmp_path / "loaded.txt"
    loaded.write_text("911111111|202312|2|2027-05-15\n922222222|202312|2|2027-05-15\n933333333\n1234567\n")
    sql, counts = build(tmp_path, "--loaded", str(loaded))
    kept = next(line for line in sql.splitlines() if line.startswith("(911111111,"))
    assert "202512" in kept and "'clear'" in kept
    assert counts["by_reason"] == {"kept": 1, "urgent": 1}
    assert "delete from public.org where ein in (933333333);" in sql and counts["left_the_files"] == 1


def test_a_form_that_first_shows_after_the_last_day_is_not_called_all_good():
    d = dt.date
    was = (202306, 3, d(2026, 11, 15))
    # November 15, 2026 is a Sunday, so the last day was Monday the 16th.
    assert hold_period(was, 202606, d(2026, 12, 8), d(2026, 12, 24))
    # The list was posted on the last day itself: the form was in on time.
    assert not hold_period(was, 202606, d(2026, 11, 9), d(2026, 11, 16))
    # Nothing newer on record, a last day still ahead, one missing year, and a year gone by with no cancellation.
    assert not hold_period(was, 202306, d(2026, 12, 8), d(2026, 12, 24))
    assert not hold_period((202312, 2, d(2027, 5, 15)), 202512, d(2026, 12, 8), d(2026, 12, 24))
    assert not hold_period((202406, 1, d(2027, 11, 15)), 202606, d(2027, 12, 8), d(2027, 12, 24))
    assert not hold_period(was, 202606, d(2027, 12, 8), d(2027, 12, 24))
    # A group with no form on record at all, and one the site does not hold.
    assert hold_period((None, 3, d(2026, 11, 15)), 202606, d(2026, 12, 8), d(2026, 12, 24))
    assert not hold_period(None, 202606, d(2026, 12, 8), d(2026, 12, 24))


def test_a_held_group_is_written_with_the_answer_it_had(tmp_path):
    (tmp_path / "eo1.csv").write_text(HEAD + "\n" + master_row("911111111", "FRIENDS OF THE LIBRARY", "202306").replace(",12,", ",6,") + "\n")
    for i in (2, 3, 4):
        (tmp_path / f"eo{i}.csv").write_text(HEAD + "\n")
    (tmp_path / "data-download-revocation.txt").write_text("")
    (tmp_path / "data-download-epostcard.txt").write_text(
        "911111111|2025|FRIENDS OF THE LIBRARY|T|F|07-01-2025|06-30-2026|||\n")
    loaded = tmp_path / "loaded.txt"
    loaded.write_text("911111111|202306|3|2026-11-15\n")
    sql, counts = build(tmp_path, "--loaded", str(loaded), "--epostcard-date", "2026-12-24")
    row_ = next(line for line in sql.splitlines() if line.startswith("(911111111,"))
    assert "'three_pending'" in row_ and "202606" not in row_ and counts["held_after_last_day"] == 1
