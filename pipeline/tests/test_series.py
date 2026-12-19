"""Tests for grouping games into series. Builds tiny game tables by hand (no CSV needed)."""
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import series


def make_players(*games: tuple) -> pd.DataFrame:
    """Each game is (gameid, league, 'YYYY-MM-DD HH:MM', map_number, winner, loser).
    One row per team is enough for the series code (it only looks at team, result and the game's info)."""
    rows = []
    for gameid, league, when, number, winner, loser in games:
        for team, result in ((winner, 1), (loser, 0)):
            rows.append({"gameid": gameid, "league": league, "date": when + ":00", "map_number": number,
                         "team": team, "result": result})
    df = pd.DataFrame(rows)
    df["map_number"] = df["map_number"].astype("Int64")
    return df


def info(df: pd.DataFrame, gameid: str, team: str) -> pd.Series:
    return df[(df["gameid"] == gameid) & (df["team"] == team)].iloc[0]


@pytest.mark.parametrize("numbers, wins, expected", [
    ([1], [1], "Bo1"),
    ([1, 2], [2], "Bo3"),         # 2-0
    ([1, 2, 3], [2, 1], "Bo3"),   # 2-1
    ([1, 2, 3], [3], "Bo5"),      # 3-0
    ([1, 2, 3, 4], [3, 1], "Bo5"),
    ([1, 2, 3, 4, 5], [3, 2], "Bo5"),
    ([1, 2], [1, 1], None),       # level: can't tell
    ([1, 3], [2], None),          # map 2 is missing from the data
    ([2, 3], [1, 1], None),       # map 1 is missing
    ([1, 2, 3, 4, 5, 6, 7], [4, 3], None),  # nonsense
])
def test_series_format_from_score(numbers, wins, expected):
    assert series.series_format(numbers, wins) == expected


def test_bo3_two_one_and_score_per_team():
    df = make_players(
        ("a1", "LCK", "2026-01-16 10:00", 1, "T1", "HLE"),
        ("a2", "LCK", "2026-01-16 11:00", 2, "HLE", "T1"),
        ("a3", "LCK", "2026-01-16 12:00", 3, "T1", "HLE"),
    )
    out = series.add_series(df)
    assert out["series_id"].unique().tolist() == ["a1"]
    assert (out["series_format"] == "Bo3").all() and (out["series_maps"] == 3).all()
    t1, hle = info(out, "a2", "T1"), info(out, "a2", "HLE")
    assert (t1.series_wins, t1.series_losses) == (2, 1)
    assert (hle.series_wins, hle.series_losses) == (1, 2)
    assert info(out, "a3", "T1").map_number == 3


def test_bo5_five_maps_like_a_real_final():
    games = [("f1", "WLDs", "2025-11-09 08:00", 1, "T1", "KT"), ("f2", "WLDs", "2025-11-09 09:00", 2, "KT", "T1"),
             ("f3", "WLDs", "2025-11-09 10:00", 3, "T1", "KT"), ("f4", "WLDs", "2025-11-09 11:00", 4, "KT", "T1"),
             ("f5", "WLDs", "2025-11-09 12:00", 5, "T1", "KT")]
    out = series.add_series(make_players(*games))
    assert (out["series_format"] == "Bo5").all() and out["series_id"].nunique() == 1
    assert (info(out, "f5", "T1").series_wins, info(out, "f5", "T1").series_losses) == (3, 2)


def test_same_teams_meeting_again_is_a_new_series():
    out = series.add_series(make_players(
        ("a1", "LCK", "2026-01-16 10:00", 1, "T1", "HLE"), ("a2", "LCK", "2026-01-16 11:00", 2, "T1", "HLE"),
        ("b1", "LCK", "2026-02-20 10:00", 1, "HLE", "T1"),  # a month later, map 1 again
    ))
    assert info(out, "a2", "T1").series_id == "a1"
    assert info(out, "b1", "T1").series_id == "b1"
    assert info(out, "b1", "T1").series_format == "Bo1"


def test_long_pause_splits_even_if_map_numbers_follow():
    out = series.add_series(make_players(
        ("a1", "LCK", "2026-01-16 10:00", 1, "T1", "HLE"), ("a2", "LCK", "2026-01-17 20:00", 2, "T1", "HLE"),
    ))
    assert out["series_id"].nunique() == 2
    assert info(out, "a2", "T1").series_format is None or pd.isna(info(out, "a2", "T1").series_format)  # starts at map 2


def test_missing_map_or_level_score_has_no_format():
    out = series.add_series(make_players(
        ("a2", "LCK", "2026-01-16 11:00", 2, "T1", "HLE"), ("a3", "LCK", "2026-01-16 12:00", 3, "T1", "HLE"),  # no map 1
        ("b1", "LPL", "2026-01-16 10:00", 1, "A", "B"), ("b2", "LPL", "2026-01-16 11:00", 2, "B", "A"),  # 1-1
    ))
    assert out["series_format"].isna().all()
    assert (out["series_id"].notna()).all()  # still grouped, just with an unknown format


def test_other_league_or_other_teams_never_mix():
    out = series.add_series(make_players(
        ("a1", "LCK", "2026-01-16 10:00", 1, "T1", "HLE"),
        ("b2", "LEC", "2026-01-16 11:00", 2, "T1", "HLE"),   # same teams, other league
        ("c2", "LCK", "2026-01-16 11:30", 2, "T1", "GEN"),   # same league, other opponent
    ))
    assert out["series_id"].nunique() == 3


def test_game_with_missing_map_number_is_left_out_but_kept():
    df = make_players(("a1", "LCK", "2026-01-16 10:00", 1, "T1", "HLE"), ("a2", "LCK", "2026-01-16 11:00", 2, "T1", "HLE"))
    df.loc[df["gameid"] == "a2", "map_number"] = pd.NA
    out = series.add_series(df)
    assert len(out) == len(df)
    assert out[out["gameid"] == "a2"]["series_id"].isna().all()
    assert (out[out["gameid"] == "a1"]["series_format"] == "Bo1").all()  # a1 is now alone
