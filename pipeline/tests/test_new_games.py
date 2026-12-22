"""Tests for adding Leaguepedia games to our history. Made-up data, no network."""
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import new_games

ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"]
TABLE = {
    "leagues": {"LoL Champions Korea": "LCK", "Tencent LoL Pro League": "LPL"},
    "teams": {"Blues Esports": "Blues"},  # "Reds" has the same name on both sites
    "players": {f"P{i} (Page)": f"oe:player:{i}" for i in range(10)},
}


def lp_game(game="LCK/Week 1_1", riot_id="LOLTMNT01_9", date="2026-12-10 10:00:00", **changes) -> pd.DataFrame:
    """One game the way Leaguepedia gives it: 10 rows, everything as text."""
    rows = []
    for i in range(10):
        blue = i < 5
        rows.append({
            "lp_game": game, "riot_id": riot_id, "date": date, "map_number": "1", "minutes": "25.083333333333",
            "lp_league": "LoL Champions Korea", "year": "2026", "split": "", "playoffs": "0",
            "lp_player": f"P{i} (Page)", "lp_name": f"P{i}", "lp_team": "Blues Esports" if blue else "Reds",
            "lp_role": ROLES[i % 5], "lp_side": "1" if blue else "2", "champion": f"Champ{i}",
            "kills": str(i), "deaths": "2", "assists": "3", "cs": "200", "won": "Yes" if blue else "No", **changes})
    return pd.DataFrame(rows, columns=list(new_games.FIELDS))


def our_rows(raw: pd.DataFrame, names: dict | None = None) -> pd.DataFrame:
    usable, _ = new_games.translate(new_games.complete_games(raw), TABLE, {"Blues", "Reds"})
    return new_games.to_our_rows(usable, names or {})


@pytest.fixture
def history() -> pd.DataFrame:
    """One older game that is already in the CSVs."""
    return our_rows(lp_game("old", "LOLTMNT01_1", "2026-12-01 10:00:00"), {"oe:player:0": "Our Zero"})


def test_a_new_game_becomes_our_rows(history):
    out = new_games.add_rows(history, lp_game(split="Spring", playoffs="1"), TABLE)
    assert len(out) == 20
    top = out[(out["gameid"] == "LOLTMNT01_9") & (out["player_id"] == "oe:player:0")].iloc[0]
    assert (top["league"], top["team"], top["side"], top["position"]) == ("LCK", "Blues", "Blue", "top")
    assert (top["result"], top["kills"], top["deaths"], top["assists"], top["cs"]) == (1, 0, 2, 3, 200)
    assert top["tournament_key"] == "lck-2026-spring-playoffs"
    assert top["game_length"] == 25 * 60 + 5
    assert top["name"] == "Our Zero"  # our spelling, not Leaguepedia's "P0"


def test_an_unknown_player_is_kept_with_their_own_id_and_printed(history, capsys):
    raw = lp_game()
    raw.loc[3, ["lp_player", "lp_name"]] = ["Brand New (Kim)", "Brand New"]
    out = new_games.add_rows(history, raw, TABLE)
    assert len(out) == 20
    row = out[out["player_id"] == "lp:Brand New (Kim)"].iloc[0]
    assert (row["name"], row["team"], row["position"], row["kills"]) == ("Brand New", "Blues", "bot", 3)
    printed = capsys.readouterr().out
    assert "UNKNOWN on Leaguepedia, player: 1" in printed
    assert "Brand New (Kim)  (1 games)" in printed


def test_unknown_players_get_file_names_that_are_safe_and_different(history):
    raw = lp_game()
    raw.loc[0, "lp_player"], raw.loc[1, "lp_player"] = "선수", "감독"  # both would become "__" without a hash
    out = new_games.add_rows(history, raw, TABLE)
    files = out[out["player_id"].str.startswith("lp:")]["safe_id"]
    assert files.nunique() == 2
    assert files.str.fullmatch(r"lp_[0-9a-f]{12}").all()


def test_an_unknown_player_moves_to_the_right_id_once_the_table_knows_them(history):
    raw = lp_game(lp_name="x")
    raw.loc[3, "lp_player"] = "Brand New"
    learned = {**TABLE, "players": {**TABLE["players"], "Brand New": "oe:player:77"}}
    ids = set(new_games.add_rows(history, raw, learned)["player_id"])
    assert "oe:player:77" in ids and "lp:Brand New" not in ids


def test_other_capitals_are_not_guessed(history, capsys):
    raw = lp_game()
    raw.loc[0, "lp_player"] = "p0 (page)"
    out = new_games.add_rows(history, raw, TABLE)
    assert "lp:p0 (page)" in set(out["player_id"])  # not quietly treated as "P0 (Page)"
    assert "p0 (page)" in capsys.readouterr().out


@pytest.mark.parametrize("column, name", [("lp_team", "Mystery Team"), ("lp_league", "Mystery Cup")])
def test_an_unknown_team_or_league_leaves_out_the_whole_game(history, capsys, column, name):
    raw = lp_game()
    rows = raw.index[:5] if column == "lp_team" else raw.index
    raw.loc[rows, column] = name
    out = new_games.add_rows(history, raw, TABLE)
    assert len(out) == 10  # only the old game
    assert f"{name}  (1 games)" in capsys.readouterr().out


def test_names_inside_an_unknown_league_are_not_listed(history, capsys):
    new_games.add_rows(history, lp_game(lp_league="Mystery Cup", lp_player="Nobody"), TABLE)
    assert "Nobody" not in capsys.readouterr().out


def test_a_game_we_already_have_is_not_added_twice(history):
    same_id = lp_game("old", "LOLTMNT01_1", "2026-12-01 10:00:00")
    no_id_same_start = lp_game("old", "", "2026-12-01 10:01:00")
    next_map = lp_game("old map 2", "", "2026-12-01 10:50:00")
    assert len(new_games.add_rows(history, same_id, TABLE)) == 10
    assert len(new_games.add_rows(history, no_id_same_start, TABLE)) == 10
    assert len(new_games.add_rows(history, next_map, TABLE)) == 20


def test_half_filled_games_wait(history, capsys):
    raw = lp_game()
    raw.loc[4, "kills"] = ""
    assert len(new_games.add_rows(history, raw, TABLE)) == 10
    assert "1 games aren't fully filled in yet" in capsys.readouterr().out


def test_no_new_games_is_fine(history):
    nothing = pd.DataFrame(columns=list(new_games.FIELDS), dtype="object")
    assert new_games.add_rows(history, nothing, TABLE).equals(history)


# ---- the saved answers ----

@pytest.fixture
def asked(tmp_path, monkeypatch) -> list[str]:
    """Keep the store in a temp folder, and note each question instead of asking it."""
    monkeypatch.setattr(new_games, "STORE", tmp_path / "lp" / "new_games.csv")
    monkeypatch.setattr(new_games, "LAST_FETCH", tmp_path / "lp" / "last_fetch.txt")
    questions: list[str] = []
    monkeypatch.setattr(new_games, "fetch", lambda since: questions.append(since) or lp_game())
    return questions


def test_asks_from_10_days_before_and_at_most_once_a_day(asked):
    now = datetime(2026, 12, 21, 6, 0)
    first = new_games.update_store("2026-12-06 20:07:22", now)
    again = new_games.update_store("2026-12-06 20:07:22", now + timedelta(hours=2))
    assert asked == ["2026-11-26"]  # the second run used the saved answer
    assert again.values.tolist() == first.values.tolist()  # saving to a file changed nothing (blanks stay blank)

    new_games.update_store("2026-12-06 20:07:22", now + timedelta(days=1))
    assert asked == ["2026-11-26", "2026-12-11"]


def test_a_new_answer_replaces_only_the_overlap():
    stored = pd.concat([lp_game("kept", date="2026-12-01 10:00:00"), lp_game("renamed", date="2026-12-10 10:00:00")])
    out = new_games.replace_from(stored, "2026-12-05", lp_game("new name", date="2026-12-10 10:00:00"))
    assert list(out["lp_game"].unique()) == ["kept", "new name"]
