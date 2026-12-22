"""Add games that are newer than our CSVs, from Leaguepedia.

Leaguepedia's own rows are kept in data/leaguepedia/ exactly as they came. They are translated to our
names on every run, so a game left out because of an unknown name comes in by itself once
leaguepedia_map.json knows that name.

We never guess a name, and every unknown one is printed. An unknown league or team leaves out the whole
game. An unknown player keeps their rows under an id of their own, "lp:<Leaguepedia page name>", until
the table knows them (then all their games move to the right player by themselves).
"""
import json
from datetime import datetime, timedelta, timezone

import pandas as pd

import clean
import config
import leaguepedia

MAP_FILE = config.ROOT / "pipeline" / "leaguepedia_map.json"
STORE = config.LEAGUEPEDIA_DIR / "new_games.csv"
LAST_FETCH = config.LEAGUEPEDIA_DIR / "last_fetch.txt"

OVERLAP = timedelta(days=10)         # ask again for the last 10 days: games are added late or corrected
MIN_BETWEEN_FETCHES = timedelta(hours=20)  # so running the pipeline twice a day doesn't ask twice
SAME_START = pd.Timedelta(minutes=10)      # same two teams starting this close together = the same game

TABLES = "ScoreboardPlayers=SP,ScoreboardGames=SG,Tournaments=T"
JOIN = "SP.GameId=SG.GameId,SG.OverviewPage=T.OverviewPage"
FIELDS = {
    "lp_game": "SG.GameId", "riot_id": "SG.RiotPlatformGameId", "date": "SG.DateTime_UTC",
    "map_number": "SG.N_GameInMatch", "minutes": "SG.Gamelength_Number",
    "lp_league": "T.League", "year": "T.Year", "split": "T.Split", "playoffs": "T.IsPlayoffs",
    "lp_player": "SP.Link", "lp_name": "SP.Name", "lp_team": "SP.Team", "lp_role": "SP.Role", "lp_side": "SP.Side",
    "champion": "SP.Champion", "kills": "SP.Kills", "deaths": "SP.Deaths", "assists": "SP.Assists",
    "cs": "SP.CS", "won": "SP.PlayerWin",
}
ORDER = "SG.DateTime_UTC,SP.GameId,SP.Role_Number,SP.Side"  # a fixed order, so pages never overlap
MUST_HAVE = ["date", "map_number", "lp_league", "year", "lp_player", "lp_team", "position", "side",
             "champion", "kills", "deaths", "assists", "result"]


# ---- asking Leaguepedia and keeping its answers ----

def fetch(since: str, until: str | None = None) -> pd.DataFrame:
    """Every scoreboard row from `since` on (dates like 2026-12-01), as text, the way Leaguepedia wrote it."""
    where = f"SG.DateTime_UTC >= '{since} 00:00:00'"
    if until:
        where += f" AND SG.DateTime_UTC < '{until} 00:00:00'"
    fields = ",".join(f"{source}={name}" for name, source in FIELDS.items())
    rows = leaguepedia.query(TABLES, fields, where, ORDER, join_on=JOIN)
    return pd.DataFrame(rows, columns=list(FIELDS), dtype="object").fillna("").astype(str)


def load_store() -> pd.DataFrame:
    if not STORE.exists():
        return pd.DataFrame(columns=list(FIELDS), dtype="object")
    return pd.read_csv(STORE, dtype=str, keep_default_na=False)


def replace_from(stored: pd.DataFrame, since: str, fresh: pd.DataFrame) -> pd.DataFrame:
    """Keep the stored games before `since`; everything after it comes from the fresh answer."""
    return pd.concat([stored[stored["date"] < since], fresh], ignore_index=True)


def update_store(newest_csv_date: str, now: datetime) -> pd.DataFrame:
    """Ask for what's new (at most once a day), save it, and return all stored rows."""
    stored = load_store()
    last = datetime.fromisoformat(LAST_FETCH.read_text().strip()) if LAST_FETCH.exists() and STORE.exists() else None
    if last and now - last < MIN_BETWEEN_FETCHES:
        print(f"Leaguepedia: already asked at {last:%Y-%m-%d %H:%M} UTC, using the saved answer")
        return stored
    start = last if last else datetime.fromisoformat(newest_csv_date)
    since = f"{start - OVERLAP:%Y-%m-%d}"
    print(f"Leaguepedia: asking for games since {since}", flush=True)
    stored = replace_from(stored, since, fetch(since))
    STORE.parent.mkdir(parents=True, exist_ok=True)
    stored.to_csv(STORE, index=False)
    LAST_FETCH.write_text(now.isoformat(timespec="seconds") + "\n")
    return stored


# ---- turning them into our rows ----

def complete_games(raw: pd.DataFrame) -> pd.DataFrame:
    """Our role / side names and real numbers, keeping only games with all 10 players filled in."""
    df = raw.copy()
    df["position"] = df["lp_role"].map(leaguepedia.ROLES)
    df["side"] = df["lp_side"].map(leaguepedia.SIDES)
    df["result"] = df["won"].map({"Yes": 1, "No": 0})
    for column in ["map_number", "year", "kills", "deaths", "assists", "cs", "minutes"]:
        df[column] = pd.to_numeric(df[column], errors="coerce")
    filled = df[MUST_HAVE].notna().all(axis=1) & (df[["lp_player", "lp_team", "champion"]] != "").all(axis=1)
    df = df[filled].drop_duplicates(["lp_game", "side", "position"], keep="last")
    df = df[df.groupby("lp_game")["position"].transform("size") == 10]
    left_out = raw["lp_game"].nunique() - df["lp_game"].nunique()
    if left_out:
        print(f"Leaguepedia: {left_out} games aren't fully filled in yet, left out for now")
    return df


def translate(df: pd.DataFrame, table: dict, our_teams: set[str]) -> tuple[pd.DataFrame, dict[str, pd.Series]]:
    """Add our league, team and player_id. Returns the rows we can use, plus {kind: unknown name -> games}.

    A player who isn't in the table gets the id "lp:<Leaguepedia page name>".
    """
    df = df.copy()
    df["league"] = df["lp_league"].map(table["leagues"])
    unknown_leagues = _games_per_name(df[df["league"].isna()], "lp_league")
    df = df[df["league"].notna()]  # names inside an unknown league don't matter

    # The table lists only teams whose names differ, so a team we already have under the same name is fine
    same_name = df["lp_team"].where(df["lp_team"].isin(our_teams))
    df["team"] = df["lp_team"].map(table["teams"]).fillna(same_name)
    df["player_id"] = df["lp_player"].map(table["players"])
    unknown = {"league": unknown_leagues,
               "team": _games_per_name(df[df["team"].isna()], "lp_team"),
               "player": _games_per_name(df[df["player_id"].isna()], "lp_player")}

    df["player_id"] = df["player_id"].fillna("lp:" + df["lp_player"])
    team_missing = df["team"].isna().groupby(df["lp_game"]).transform("any")
    return df[~team_missing], unknown


def _games_per_name(rows: pd.DataFrame, column: str) -> pd.Series:
    return rows.groupby(column)["lp_game"].nunique().sort_values(ascending=False)


def to_our_rows(df: pd.DataFrame, our_names: dict[str, str]) -> pd.DataFrame:
    """The same columns as clean.clean_players gives."""
    split = df["split"].where(df["split"] != "")  # blank -> missing, like the CSVs
    playoffs = df["playoffs"] == "1"
    year = df["year"].astype(int)
    return pd.DataFrame({
        "gameid": df["riot_id"].where(df["riot_id"] != "", "lp:" + df["lp_game"]),
        "date": df["date"], "map_number": df["map_number"].astype("Int64"),
        "league": df["league"], "year": year, "split": split, "playoffs": playoffs,
        "tournament_key": [clean.tournament_key(*t) for t in zip(df["league"], year, split, playoffs)],
        "is_international": df["league"].isin(config.INTERNATIONAL_LEAGUES),
        "partial": False, "side": df["side"], "position": df["position"],
        "player_id": df["player_id"], "safe_id": df["player_id"].map(clean.make_safe_id),
        # Keep showing the name we already use, so it doesn't flip between the two sites' spellings
        "name": df["player_id"].map(our_names).fillna(df["lp_name"]),
        "team": df["team"], "champion": df["champion"],
        "result": df["result"].astype(int), "kills": df["kills"].astype(int),
        "deaths": df["deaths"].astype(int), "assists": df["assists"].astype(int),
        "cs": df["cs"].astype("Int64"), "game_length": (df["minutes"] * 60).round().astype("Int64"),
    }).drop_duplicates(["gameid", "side", "position"], keep="last").reset_index(drop=True)


def already_ours(new: pd.DataFrame, players: pd.DataFrame) -> set[str]:
    """Game ids in `new` that the CSVs already have: the same id, or the same two teams starting together."""
    def one_row_per_game(df: pd.DataFrame) -> pd.DataFrame:
        games = df.groupby("gameid").agg(date=("date", "first"), teams=("team", lambda t: "|".join(sorted(set(t)))))
        return games.assign(when=pd.to_datetime(games["date"])).reset_index()

    nearby = players[players["date"] >= str(pd.to_datetime(new["date"].min()) - SAME_START)]
    pairs = one_row_per_game(new).merge(one_row_per_game(nearby), on="teams", suffixes=("", "_ours"))
    same_time = pairs[(pairs["when"] - pairs["when_ours"]).abs() <= SAME_START]
    return set(same_time["gameid"]) | (set(new["gameid"]) & set(players["gameid"]))


def report_unknown(unknown: dict[str, pd.Series]) -> None:
    effect = {"league": "games left out", "team": "games left out", "player": "kept, with an lp: id of their own"}
    for kind, names in unknown.items():
        if len(names):
            print(f"\n*** UNKNOWN on Leaguepedia, {kind}: {len(names)} ({effect[kind]})")
            for name, games in names.items():
                print(f"      {name}  ({games} games)")


def add_rows(players: pd.DataFrame, raw: pd.DataFrame, table: dict) -> pd.DataFrame:
    """Our CSV rows plus the Leaguepedia games they don't have yet. The CSVs win when both have a game."""
    raw = raw[~raw["riot_id"].isin(set(players["gameid"]))]
    usable, unknown = translate(complete_games(raw), table, set(players["team"]))
    report_unknown(unknown)
    if usable.empty:
        print("Leaguepedia: no new games")
        return players
    our_names = players.sort_values("date").groupby("player_id")["name"].last().to_dict()
    new = to_our_rows(usable, our_names)
    new = new[~new["gameid"].isin(already_ours(new, players))]
    print(f"\nLeaguepedia: added {new['gameid'].nunique()} new games ({len(new)} player rows): "
          f"{new.drop_duplicates('gameid')['league'].value_counts().to_dict()}")
    return pd.concat([players, new[players.columns]], ignore_index=True)


def add_new_games(players: pd.DataFrame) -> pd.DataFrame:
    table = json.loads(MAP_FILE.read_text(encoding="utf-8"))
    raw = update_store(players["date"].max(), datetime.now(timezone.utc).replace(tzinfo=None))
    return add_rows(players, raw, table)
