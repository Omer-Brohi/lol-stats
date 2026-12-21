"""Tests for cleaning, the head-to-head join and the JSON build. Uses only the tiny fixture CSV."""
import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build
import clean
import series

FIXTURE = Path(__file__).parent / "fixtures" / "mini.csv"


@pytest.fixture
def players() -> pd.DataFrame:
    return clean.clean_players(clean.load_raw([FIXTURE]), min_rows=1)


@pytest.fixture
def with_opponents(players) -> pd.DataFrame:
    return clean.attach_opponents(series.add_series(players))


def test_keeps_only_player_rows(players):
    assert len(players) == 30  # 3 games x 10 players, team rows dropped
    assert set(players["position"]) == {"top", "jng", "mid", "bot", "sup"}


def test_missing_column_stops_with_clear_error(tmp_path):
    bad = tmp_path / "bad.csv"
    bad.write_text("gameid,league\nG1,LCK\n")
    with pytest.raises(ValueError, match="missing required columns"):
        clean.load_raw([bad])


def test_too_few_rows_stops():
    raw = clean.load_raw([FIXTURE])
    with pytest.raises(ValueError, match="data looks broken"):
        clean.clean_players(raw, min_rows=1000)


def test_blank_player_id_falls_back_to_name(players):
    row = players[players["name"] == "小明"].iloc[0]
    assert row.player_id == "name:小明"
    assert row.safe_id.startswith("n_")  # hashed, so non-English names can't clash


def test_safe_id_has_no_colons():
    assert clean.make_safe_id("oe:player:abc123") == "oe_player_abc123"


def test_partial_game_keeps_missing_cs_as_na(players):
    partial = players[players["partial"]]
    assert len(partial) == 10
    assert partial["cs"].isna().sum() == 1


def test_international_and_tournament_key(players):
    worlds = players[players["gameid"] == "G3"].iloc[0]
    lck = players[players["gameid"] == "G1"].iloc[0]
    assert worlds.is_international and not lck.is_international
    assert lck.tournament_key == "lck-2026-summer"
    assert worlds.tournament_key == "wlds-2026-playoffs"  # blank split is skipped
    lpl = players[players["gameid"] == "G2"].iloc[0]
    assert lpl.tournament_key == "lpl-2026-split-2-playoffs"


def test_h2h_opponent_is_same_role_other_side(with_opponents):
    faker = with_opponents[(with_opponents["name"] == "Faker") & (with_opponents["gameid"] == "G1")].iloc[0]
    assert faker.opp_name == "Chovy" and faker.opp_team == "Gen.G"
    assert (faker.opp_kills, faker.opp_deaths, faker.opp_assists) == (2, 6, 1)
    # the join is symmetric: Chovy's opponent is Faker
    chovy = with_opponents[with_opponents["name"] == "Chovy"].iloc[0]
    assert chovy.opp_name == "Faker"
    assert with_opponents["opp_player_id"].notna().all()
    assert len(with_opponents) == 30  # the join must not add or lose rows


def test_missing_opponent_gives_na_not_a_crash(players):
    lonely = players[~((players["gameid"] == "G1") & (players["side"] == "Red") & (players["position"] == "mid"))]
    out = clean.attach_opponents(lonely)
    faker = out[(out["name"] == "Faker") & (out["gameid"] == "G1")].iloc[0]
    assert pd.isna(faker.opp_player_id)


def test_report_flags_unknown_league(players, capsys):
    players = players.assign(league=["NEWLEAGUE"] + list(players["league"][1:]))
    assert clean.report_leagues(players) == ["NEWLEAGUE"]


def test_build_writes_player_files_newest_first(with_opponents, tmp_path):
    build.build_all(with_opponents, tmp_path, ["mini.csv"], [2026])
    index = json.loads((tmp_path / "players" / "index.json").read_text(encoding="utf-8"))
    assert len(index) == 20  # 20 different players
    faker = json.loads((tmp_path / "players" / "oe_player_faker.json").read_text(encoding="utf-8"))
    assert faker["name"] == "Faker" and faker["position"] == "mid"
    assert [g["gameId"] for g in faker["games"]] == ["G3", "G1"]  # newest first
    game = faker["games"][1]
    assert game["result"] == 1 and game["opponent"]["name"] == "Chovy"
    assert game["isInternational"] is False and faker["games"][0]["isInternational"] is True
    meta = json.loads((tmp_path / "meta.json").read_text())
    assert meta["rowCount"] == 30 and meta["years"] == [2026]


def test_renamed_player_shows_latest_name(with_opponents, tmp_path):
    build.build_all(with_opponents, tmp_path, ["mini.csv"], [2026])
    oner = json.loads((tmp_path / "players" / "oe_player_oner.json").read_text(encoding="utf-8"))
    assert oner["name"] == "Oner2" and len(oner["games"]) == 2  # one file, both games


def test_partial_game_cs_is_null_in_json(with_opponents, tmp_path):
    build.build_all(with_opponents, tmp_path, ["mini.csv"], [2026])
    # Ig1's side/role is the one whose CS was blanked; its opponent is Wa1 (blue top)
    wa1 = json.loads((tmp_path / "players" / "oe_player_w1.json").read_text(encoding="utf-8"))
    assert wa1["games"][0]["opponent"]["cs"] is None


def test_build_writes_series_info(with_opponents, tmp_path):
    build.build_all(with_opponents, tmp_path, ["mini.csv"], [2026])
    faker = json.loads((tmp_path / "players" / "oe_player_faker.json").read_text(encoding="utf-8"))
    # G1 is a single map (map 1, T1 won): a Bo1 from T1's point of view
    assert faker["games"][1]["series"] == {"id": "G1", "map": 1, "format": "Bo1", "maps": 1, "wins": 1, "losses": 0}
    assert faker["games"][0]["series"]["losses"] == 1  # G3: T1 lost its only map


def test_build_writes_tournaments(with_opponents, tmp_path):
    build.build_all(with_opponents, tmp_path, ["mini.csv"], [2026])
    index = json.loads((tmp_path / "tournaments" / "index.json").read_text(encoding="utf-8"))
    assert len(index) == 3
    assert [t["endDate"] for t in index] == sorted((t["endDate"] for t in index), reverse=True)  # newest first
    by_key = {t["key"]: t for t in index}
    assert by_key["wlds-2026-playoffs"]["isInternational"] is True
    assert by_key["wlds-2026-playoffs"]["name"] == "WLDs 2026 Playoffs"
    assert by_key["lck-2026-summer"]["name"] == "LCK 2026 Summer"
    assert by_key["lck-2026-summer"]["games"] == 1 and by_key["lck-2026-summer"]["teams"] == 2
    lck = json.loads((tmp_path / "tournaments" / "lck-2026-summer.json").read_text(encoding="utf-8"))
    assert lck["startDate"] == lck["endDate"] == "2026-06-01"
    records = {t["name"]: t for t in lck["teamRecords"]}
    assert (records["T1"]["mapWins"], records["T1"]["mapLosses"]) == (1, 0)
    assert (records["T1"]["seriesWins"], records["Gen.G"]["seriesLosses"]) == (1, 1)  # a Bo1 counts as a series
    assert lck["teamRecords"][0]["name"] == "T1"  # best record first
    assert len(lck["players"]) == 10
    faker = next(p for p in lck["players"] if p["name"] == "Faker")
    assert faker["file"] == "oe_player_faker" and faker["position"] == "mid" and len(faker["games"]) == 1
    assert faker["games"][0]["kills"] == 6 and faker["games"][0]["opponentTeam"] == "Gen.G"
