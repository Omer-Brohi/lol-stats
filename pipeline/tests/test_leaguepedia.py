"""Tests for asking Leaguepedia and for matching its names to ours. Made-up data, no network."""
import sys
from pathlib import Path

import pandas as pd
import pytest
import requests

PIPELINE = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(PIPELINE), str(PIPELINE / "analysis")]

import leaguepedia
import match_leaguepedia as match

LP_ROLE = {"top": "Top", "jng": "Jungle", "mid": "Mid", "bot": "Bot", "sup": "Support"}


# ---- asking politely ----

class FakeApi:
    """Stands in for requests.get: gives the prepared answers one after another."""

    def __init__(self, *answers):
        self.answers, self.offsets = list(answers), []

    def __call__(self, url, params, headers, timeout):
        self.offsets.append(params["offset"])
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        response = requests.Response()
        response.status_code = 200
        response.json = lambda: answer
        return response


def page(n: int) -> dict:
    return {"cargoquery": [{"title": {"n": i}} for i in range(n)]}


@pytest.fixture
def waits(monkeypatch) -> list[float]:
    slept: list[float] = []
    monkeypatch.setattr(leaguepedia.time, "sleep", slept.append)
    return slept


def ask(monkeypatch, *answers) -> tuple[list[dict], FakeApi]:
    api = FakeApi(*answers)
    monkeypatch.setattr(leaguepedia.requests, "get", api)
    return leaguepedia.query("T", "f", "w", "o"), api


def test_reads_every_page(monkeypatch, waits):
    rows, api = ask(monkeypatch, page(500), page(500), page(3))
    assert len(rows) == 1003
    assert api.offsets == [0, 500, 1000]


def test_waits_when_told_to_slow_down(monkeypatch, waits):
    rows, api = ask(monkeypatch, {"error": {"code": "ratelimited"}}, page(2))
    assert len(rows) == 2
    assert api.offsets == [0, 0]  # the same page again
    assert waits == [leaguepedia.RATE_LIMIT_WAIT]


def test_gives_up_after_enough_tries(monkeypatch, waits):
    failures = [requests.ConnectionError("no network")] * leaguepedia.MAX_TRIES
    with pytest.raises(leaguepedia.LeaguepediaError, match="no network"):
        ask(monkeypatch, *failures)


def test_a_wrong_question_is_not_repeated(monkeypatch, waits):
    with pytest.raises(leaguepedia.LeaguepediaError, match="bad field"):
        ask(monkeypatch, {"error": {"code": "internal", "info": "bad field"}})
    assert waits == []


# ---- matching names ----

def our_game(gameid: str, date: str, names: list[str], league: str = "LCK", kills: int = 1) -> pd.DataFrame:
    """10 player rows; names are given blue top..sup, then red top..sup."""
    rows = []
    for i, name in enumerate(names):
        rows.append({"gameid": gameid, "date": date, "league": league, "side": "Blue" if i < 5 else "Red",
                     "position": list(LP_ROLE)[i % 5], "player_id": f"id:{name}", "team": "Blues" if i < 5 else "Reds",
                     "champion": f"Champ{i}", "kills": kills + i, "deaths": 2, "assists": 3})
    return pd.DataFrame(rows)


def leaguepedia_game(ours: pd.DataFrame, riot_id: str | None, date: str, links: list[str]) -> list[dict]:
    """The same game the way Leaguepedia writes it (numbers as text, its own names)."""
    return [{"lp_game": f"page/{date}", "riot_id": riot_id, "lp_date": date, "lp_league": "LoL Champions Korea",
             "lp_player": link, "lp_team": "Blues Esports" if r.side == "Blue" else "Reds",
             "lp_role": LP_ROLE[r.position], "lp_side": "1" if r.side == "Blue" else "2",
             "champion": r.champion, "kills": str(r.kills), "deaths": str(r.deaths), "assists": str(r.assists)}
            for r, link in zip(ours.itertuples(), links)]


OURS = [f"p{i}" for i in range(10)]
LINKS = [f"P{i} (Page)" for i in range(10)]


def test_pairs_by_riot_id_and_builds_the_table():
    ours = our_game("LOLTMNT01_1", "2026-01-01 10:00:00", OURS)
    lp = match.tidy(leaguepedia_game(ours, "LOLTMNT01_1", "2026-01-01 10:00:00", LINKS))
    table, conflicts = match.build_map(match.pair_by_id(ours, lp))
    assert table["players"]["P3 (Page)"] == "id:p3"
    assert table["leagues"] == {"LoL Champions Korea": "LCK"}
    assert table["teams"] == {"Blues Esports": "Blues"}  # "Reds" is the same on both sides, so not listed
    assert not any(conflicts.values())


def test_pairs_by_scoreboard_when_there_is_no_shared_id():
    ours = our_game("13411_game_1", "2026-08-14 09:00:30", OURS, league="LPL")
    same = leaguepedia_game(ours, None, "2026-08-14 09:00:00", LINKS)
    assert len(match.pair_by_scoreboard(ours, match.tidy(same))) == 10

    other_day = leaguepedia_game(ours, None, "2026-08-15 09:00:00", LINKS)
    assert match.pair_by_scoreboard(ours, match.tidy(other_day)).empty

    one_different = [dict(row) for row in same]
    one_different[0]["kills"] = "99"
    assert match.pair_by_scoreboard(ours, match.tidy(one_different)).empty  # 9 of 10 isn't good enough


def test_a_disagreement_is_reported_and_the_most_seen_wins():
    pairs = pd.DataFrame({"date": ["2026-01-03", "2026-01-02", "2026-01-01"],
                          "lp_player": ["Link"] * 3, "player_id": ["id:new", "id:old", "id:old"]})
    result, conflicts = match.names(pairs, "lp_player", "player_id")
    assert result == {"Link": "id:old"}
    assert len(conflicts) == 1


def test_chosen_games_show_everyone_newest_and_oldest():
    games = [our_game(f"LOLTMNT01_{day}", f"2026-01-0{day} 10:00:00", OURS) for day in (1, 2, 3)]
    assert match.choose_games(pd.concat(games)) == ["LOLTMNT01_1", "LOLTMNT01_3"]  # the middle one adds nobody
