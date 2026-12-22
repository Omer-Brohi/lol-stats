"""Build pipeline/leaguepedia_map.json: Leaguepedia's names -> Oracle's Elixir's.

    python pipeline/analysis/match_leaguepedia.py       (about 20 minutes; needs the CSVs in data/raw/)

The two sites sometimes spell players and teams differently. We don't guess from the spelling:
we take games that BOTH have, and see who played the same role on the same side.
- Most games share Riot's game id, so they pair up directly.
- LPL games (and a few others) don't, so they pair up by start time + the exact scoreboard.

To be polite we don't download every game, only enough to see each player's newest and oldest one.
Run it again now and then (for example once a split) to pick up new players.
"""
import json
import sys
import time
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))  # so `import config` works from anywhere

import clean
import config
import leaguepedia

MAP_FILE = config.ROOT / "pipeline" / "leaguepedia_map.json"
RIOT_ID = r"^[A-Z0-9]+_\d+$"  # e.g. LOLTMNT02_499492
GAMES_PER_QUESTION = 49       # 49 games = 490 rows, so each question fits on one page of 500
TIMES_PER_QUESTION = 25       # start times are longer to write than ids, so fewer per question
START_WINDOW = pd.Timedelta(minutes=5)

TABLES = "ScoreboardPlayers=SP,ScoreboardGames=SG,Tournaments=T"
JOIN = "SP.GameId=SG.GameId,SG.OverviewPage=T.OverviewPage"
FIELDS = ("SG.GameId=lp_game,SG.RiotPlatformGameId=riot_id,SG.DateTime_UTC=lp_date,T.League=lp_league,"
          "SP.Link=lp_player,SP.Team=lp_team,SP.Role=lp_role,SP.Side=lp_side,SP.Champion=champion,"
          "SP.Kills=kills,SP.Deaths=deaths,SP.Assists=assists")
ORDER = "SG.DateTime_UTC,SP.GameId,SP.Role_Number,SP.Side"
SCOREBOARD = ["side", "position", "champion", "kills", "deaths", "assists"]


def choose_games(players: pd.DataFrame) -> list[str]:
    """A small set of games that shows every player's (and league's and team's) newest and oldest game."""
    chosen: set[str] = set()
    for newest_first in (True, False):
        ordered = players.sort_values(["date", "gameid"], ascending=not newest_first, kind="stable")
        seen: set = set()
        for gameid, rows in ordered.groupby("gameid", sort=False):
            here = {("player", p) for p in rows["player_id"]} | {("team", t) for t in rows["team"]}
            here.add(("league", rows["league"].iloc[0]))
            if not here <= seen:  # someone we haven't seen yet
                chosen.add(gameid)
                seen |= here
    return sorted(chosen)


def tidy(rows: list[dict]) -> pd.DataFrame:
    """Leaguepedia rows with our role / side names and real numbers. Rows without a player are dropped."""
    lp = pd.DataFrame(rows)
    lp["position"] = lp["lp_role"].map(leaguepedia.ROLES)
    lp["side"] = lp["lp_side"].astype(str).map(leaguepedia.SIDES)
    for column in ["kills", "deaths", "assists"]:
        lp[column] = pd.to_numeric(lp[column], errors="coerce")
    lp = lp.dropna(subset=["position", "side", "champion", "kills", "deaths", "assists"])
    return lp[lp["lp_player"].fillna("").str.strip() != ""]


def pair_by_id(players: pd.DataFrame, lp: pd.DataFrame) -> pd.DataFrame:
    """Same Riot game id, side and role. The champion must agree too, as a safety check."""
    return players.merge(lp, left_on=["gameid", "side", "position", "champion"],
                         right_on=["riot_id", "side", "position", "champion"], suffixes=("", "_lp"))


def pair_by_scoreboard(players: pd.DataFrame, lp: pd.DataFrame) -> pd.DataFrame:
    """Same start time (give or take 5 minutes), and all 10 players with the same champion and K/D/A."""
    pairs = players.merge(lp, on=SCOREBOARD)
    gap = (pd.to_datetime(pairs["date"]) - pd.to_datetime(pairs["lp_date"])).abs()
    pairs = pairs[gap <= START_WINDOW]
    size = pairs.groupby(["gameid", "lp_game"])["position"].transform("size")
    return pairs[size == 10]


def names(pairs: pd.DataFrame, lp_column: str, our_column: str) -> tuple[dict[str, str], list[str]]:
    """{Leaguepedia name: our name}, plus a line for every name that pointed at more than one of ours.

    Oracle's Elixir sometimes leaves a player's id empty, and we then use "name:<name>". If the same
    Leaguepedia player also has a real id, the real one always wins (and that isn't counted as a conflict).
    """
    result, conflicts = {}, []
    newest_first = pairs.sort_values("date", ascending=False, kind="stable")
    for lp_name, rows in newest_first.groupby(lp_column):
        ours = rows[our_column]
        real = ours[~ours.str.startswith("name:")]
        ours = real if len(real) else ours
        counts = ours.value_counts()
        if len(counts) > 1:
            conflicts.append(f"{lp_name}: {counts.to_dict()}")
        best = counts[counts == counts.max()].index  # most seen; the newest game breaks a tie
        result[lp_name] = next(name for name in ours if name in best)
    return result, conflicts


def build_map(pairs: pd.DataFrame) -> tuple[dict, dict[str, list[str]]]:
    leagues, league_conflicts = names(pairs, "lp_league", "league")
    teams, team_conflicts = names(pairs, "lp_team", "team")
    players, player_conflicts = names(pairs, "lp_player", "player_id")
    table = {
        "about": "Made by pipeline/analysis/match_leaguepedia.py. Leaguepedia name -> Oracle's Elixir name or id. "
                 "Teams are listed only when the two names differ.",
        "leagues": dict(sorted(leagues.items())),
        "teams": {lp: ours for lp, ours in sorted(teams.items()) if lp != ours},
        "players": dict(sorted(players.items())),
    }
    return table, {"leagues": league_conflicts, "teams": team_conflicts, "players": player_conflicts}


def fetch(conditions: list[str]) -> pd.DataFrame:
    rows: list[dict] = []
    for number, where in enumerate(conditions, 1):
        print(f"Question {number} of {len(conditions)}", flush=True)
        rows += leaguepedia.query(TABLES, FIELDS, where, ORDER, join_on=JOIN)
        time.sleep(leaguepedia.PAUSE_SECONDS)
    return tidy(rows)


def chunks(items: list, size: int) -> list[list]:
    return [items[i:i + size] for i in range(0, len(items), size)]


def around(when: str) -> str:
    start, end = pd.Timestamp(when) - START_WINDOW, pd.Timestamp(when) + START_WINDOW
    return f"(SG.DateTime_UTC >= '{start}' AND SG.DateTime_UTC <= '{end}')"


def load_players() -> pd.DataFrame:
    paths = sorted(config.RAW_DIR.glob("*_LoL_esports_match_data_from_OraclesElixir.csv"))
    if not paths:
        raise SystemExit(f"No Oracle's Elixir CSVs in {config.RAW_DIR}")
    return clean.clean_players(clean.load_raw(paths))


def main() -> None:
    players = load_players()
    has_riot_id = players["gameid"].str.match(RIOT_ID)
    with_id, without_id = players[has_riot_id], players[~has_riot_id]

    id_games = choose_games(with_id)
    other = without_id[without_id["gameid"].isin(choose_games(without_id))]
    times = sorted(other.drop_duplicates("gameid")["date"])
    print(f"Asking Leaguepedia about {len(id_games)} games by id and {len(times)} by start time", flush=True)

    by_id = pair_by_id(with_id, fetch([
        "SG.RiotPlatformGameId IN ({})".format(",".join(f"'{g}'" for g in part))
        for part in chunks(id_games, GAMES_PER_QUESTION)]))
    by_score = pair_by_scoreboard(other, fetch([
        "(" + " OR ".join(around(t) for t in part) + ")" for part in chunks(times, TIMES_PER_QUESTION)]))
    table, conflicts = build_map(pd.concat([by_id, by_score], ignore_index=True))

    print(f"\nPaired {by_id['gameid'].nunique()} of {len(id_games)} games by id "
          f"({len(by_id)} of {with_id['gameid'].isin(id_games).sum()} player rows), "
          f"{by_score['gameid'].nunique()} of {len(times)} by scoreboard")
    for kind, ours, column in [("leagues", players["league"], "leagues"), ("players", players["player_id"], "players")]:
        missing = sorted(set(ours) - set(table[column].values()))
        print(f"{kind}: {len(table[column])} Leaguepedia names -> {len(set(table[column].values()))} "
              f"of our {ours.nunique()}. Not matched: {len(missing)} {missing[:15]}")
    print(f"teams: {len(table['teams'])} with a different name")
    for kind, lines in conflicts.items():
        print(f"{kind} that pointed at more than one of ours: {len(lines)}")
        for line in lines[:25]:
            print("   ", line)

    MAP_FILE.write_text(json.dumps(table, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {MAP_FILE} ({MAP_FILE.stat().st_size / 1000:.0f} KB)")


if __name__ == "__main__":
    main()
