"""Read the raw CSVs, check them, and return one tidy table of player rows."""
import hashlib
import re
from pathlib import Path

import pandas as pd

import config

# Columns we read (checked against the real files). Missing ones stop the pipeline.
REQUIRED_COLUMNS = [
    "gameid", "datacompleteness", "league", "year", "split", "playoffs", "date", "game",
    "side", "position", "playername", "playerid", "teamname", "teamid", "champion",
    "result", "kills", "deaths", "assists", "total cs", "gamelength",
]
PLAYER_POSITIONS = ["top", "jng", "mid", "bot", "sup"]
# Rows missing any of these are useless for stats, so they are dropped (and counted).
ESSENTIAL = ["gameid", "date", "side", "position", "playername", "teamname",
             "champion", "result", "kills", "deaths", "assists"]
OTHER_SIDE = {"Blue": "Red", "Red": "Blue"}


def check_columns(columns: list[str], source: str) -> None:
    missing = [c for c in REQUIRED_COLUMNS if c not in columns]
    if missing:
        raise ValueError(f"{source} is missing required columns: {missing}. "
                         "Oracle's Elixir may have changed its format.")


def load_raw(paths: list[Path]) -> pd.DataFrame:
    """Read and stack the CSV files, keeping only the columns we use."""
    frames = []
    for path in paths:
        check_columns(list(pd.read_csv(path, nrows=0).columns), path.name)
        frames.append(pd.read_csv(path, usecols=REQUIRED_COLUMNS, low_memory=False))
    return pd.concat(frames, ignore_index=True)


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def make_safe_id(player_id: str) -> str:
    """File-name-safe version of a player id (no colons, slashes or odd characters)."""
    for start, prefix in [("name:", "n_"), ("lp:", "lp_")]:
        if player_id.startswith(start):
            # No real id: hash the name so non-English names can't collide as "____"
            return prefix + hashlib.sha1(player_id.encode("utf-8")).hexdigest()[:12]
    return re.sub(r"[^A-Za-z0-9_-]", "_", player_id)


def tournament_key(league: str, year: int, split: str | None, playoffs: bool) -> str:
    parts = [league, str(year), split if isinstance(split, str) else "", "playoffs" if playoffs else ""]
    return slugify(" ".join(p for p in parts if p))


def clean_players(raw: pd.DataFrame, min_rows: int = config.MIN_PLAYER_ROWS) -> pd.DataFrame:
    """Keep the 10 player rows per game, fix types, add ids and tournament info."""
    df = raw[raw["position"].isin(PLAYER_POSITIONS)].copy()

    before = len(df)
    df = df.dropna(subset=ESSENTIAL)
    for column in ["result", "kills", "deaths", "assists"]:
        df[column] = pd.to_numeric(df[column], errors="coerce")
    df = df.dropna(subset=["result", "kills", "deaths", "assists"])
    df = df[df["side"].isin(OTHER_SIDE)]
    dropped = before - len(df)
    if dropped:
        print(f"Dropped {dropped} player rows with missing essential values")

    # Partial games can leave CS blank, so keep it as a nullable integer
    df["cs"] = pd.to_numeric(df["total cs"], errors="coerce").astype("Int64")
    df["game_length"] = pd.to_numeric(df["gamelength"], errors="coerce").astype("Int64")
    for column in ["result", "kills", "deaths", "assists"]:
        df[column] = df[column].astype(int)
    df["playoffs"] = df["playoffs"].fillna(0).astype(int).astype(bool)

    # Same game + side + role can only appear once; keep the last copy if a file repeats it
    df = df.drop_duplicates(["gameid", "side", "position"], keep="last")

    has_id = df["playerid"].notna() & (df["playerid"].astype(str).str.strip() != "")
    df["player_id"] = df["playerid"].astype(str).str.strip().where(has_id, "name:" + df["playername"].astype(str))
    df["safe_id"] = df["player_id"].map(make_safe_id)

    df["is_international"] = df["league"].isin(config.INTERNATIONAL_LEAGUES)
    df["tournament_key"] = [
        tournament_key(l, y, s, p)
        for l, y, s, p in zip(df["league"], df["year"], df["split"], df["playoffs"])
    ]
    df["partial"] = df["datacompleteness"].eq("partial")

    df["map_number"] = pd.to_numeric(df["game"], errors="coerce").astype("Int64")  # map 1, 2, 3... of its series
    df = df.rename(columns={"playername": "name", "teamname": "team"})
    keep = ["gameid", "date", "map_number", "league", "year", "split", "playoffs", "tournament_key", "is_international", "partial",
            "side", "position", "player_id", "safe_id", "name", "team", "champion",
            "result", "kills", "deaths", "assists", "cs", "game_length"]
    df = df[keep].reset_index(drop=True)

    if len(df) < min_rows:
        raise ValueError(f"Only {len(df)} player rows after cleaning (expected at least "
                         f"{min_rows}). Not continuing: the data looks broken.")
    return df


def attach_opponents(players: pd.DataFrame) -> pd.DataFrame:
    """Add the opponent: same game, same role, other side. Missing opponent -> empty (NA) columns."""
    opp_columns = ["player_id", "name", "team", "champion", "kills", "deaths", "assists", "cs"]
    opp = players[["gameid", "position", "side"] + opp_columns].copy()
    opp = opp.rename(columns={c: f"opp_{c}" for c in opp_columns})
    opp = opp.rename(columns={"side": "_side"})

    out = players.copy()
    out["_side"] = out["side"].map(OTHER_SIDE)
    out = out.merge(opp, on=["gameid", "position", "_side"], how="left", validate="many_to_one")
    return out.drop(columns="_side")


def report_leagues(players: pd.DataFrame) -> list[str]:
    """Print every league code with its game count, and flag codes we have never seen."""
    games = players.groupby("league")["gameid"].nunique().sort_values(ascending=False)
    print(f"League codes found ({len(games)}):")
    for league, count in games.items():
        kind = "international" if league in config.INTERNATIONAL_LEAGUES else "domestic"
        print(f"  {league:<10} {count:>5} games  {kind}")
    known = config.INTERNATIONAL_LEAGUES | config.KNOWN_DOMESTIC_LEAGUES
    new = sorted(set(games.index) - known)
    if new:
        print(f"\n*** NEW league codes not in config.py (decide: international or domestic?): {new}")
    return new
