"""Group single games (maps) into series (a whole Bo1 / Bo3 / Bo5 match).

Oracle's Elixir has no "series id", but each game has a `game` number (map 1, 2, 3...).
So a series is: the same league and the same two teams, with map numbers going 1, 2, 3...
one after another, no more than SERIES_MAX_GAP apart. A new series starts as soon as the
map number doesn't follow on (for example map 1 appearing again) or there is a long pause.
"""
import pandas as pd

# Maps of one series are played within a few hours. Real gaps seen in 2025-2026: 0.6 to 5 hours,
# then jumps of 20+ hours, which are a different series (or a missing game in the data).
SERIES_MAX_GAP = pd.Timedelta(hours=12)


def series_format(map_numbers: list[int], wins_by_team: list[int]) -> str | None:
    """Work out Bo1 / Bo3 / Bo5 from the score. None = can't tell (so it stays out of the series view).

    Winner has 1 map win -> Bo1, 2 -> Bo3, 3 -> Bo5. A series whose map numbers aren't 1, 2, 3...
    (a map is missing from the data) or that ended level (for example 1-1) can't be trusted.
    """
    if sorted(map_numbers) != list(range(1, len(map_numbers) + 1)):
        return None
    top = max(wins_by_team)
    low = len(map_numbers) - top  # two teams, and every map has one winner
    if top == low:
        return None
    if top == 1:
        return "Bo1"
    if top == 2 and low <= 1:
        return "Bo3"
    if top == 3 and low <= 2:
        return "Bo5"
    return None


def _game_table(players: pd.DataFrame) -> pd.DataFrame:
    """One row per game: the two teams, the winner, the map number. Games that don't fit are left out."""
    rows = players.groupby("gameid").agg(
        league=("league", "first"), date=("date", "first"), map_number=("map_number", "first"),
        teams=("team", lambda s: tuple(sorted(set(s)))),
    )
    winners = players[players["result"] == 1].groupby("gameid")["team"].agg(lambda s: tuple(sorted(set(s))))
    rows["winner"] = winners.reindex(rows.index).map(lambda t: t[0] if isinstance(t, tuple) and len(t) == 1 else None)
    rows["when"] = pd.to_datetime(rows["date"], errors="coerce")
    ok = (rows["teams"].map(len) == 2) & rows["winner"].notna() & rows["map_number"].notna() & rows["when"].notna()
    return rows[ok].reset_index()


def assign_series(games: pd.DataFrame) -> pd.Series:
    """Series id for each gameid (the id is the gameid of the series' first game in our data)."""
    games = games.sort_values(["league", "teams", "when", "gameid"])
    series_ids: dict[str, str] = {}
    prev = None  # (league, teams, map_number, when) of the previous game
    current = ""
    for row in games.itertuples(index=False):
        continues = (
            prev is not None
            and prev[0] == row.league and prev[1] == row.teams
            and row.map_number == prev[2] + 1
            and row.when - prev[3] <= SERIES_MAX_GAP
        )
        if not continues:
            current = row.gameid
        series_ids[row.gameid] = current
        prev = (row.league, row.teams, row.map_number, row.when)
    return pd.Series(series_ids, name="series_id")


def add_series(players: pd.DataFrame) -> pd.DataFrame:
    """Add series_id, map_number, series_format, series_maps, series_wins, series_losses to each player row.

    series_wins / series_losses are from the player's own team's point of view.
    Rows whose game couldn't be placed in a series get empty (NA) series columns.
    """
    games = _game_table(players)
    games["series_id"] = games["gameid"].map(assign_series(games))

    wins = games.groupby(["series_id", "winner"]).size().rename("series_wins").reset_index()
    wins = wins.rename(columns={"winner": "team"})
    summary = games.groupby("series_id").agg(
        series_maps=("gameid", "size"),
        map_numbers=("map_number", lambda s: [int(x) for x in s]),
    )
    per_team = wins.groupby("series_id")["series_wins"].agg(list)  # a team with 0 wins has no entry
    summary["series_format"] = [
        series_format(maps, per_team[sid]) for sid, maps in summary["map_numbers"].items()
    ]
    summary = summary.drop(columns="map_numbers")

    out = players.merge(games[["gameid", "series_id"]], on="gameid", how="left")
    out = out.merge(summary, left_on="series_id", right_index=True, how="left")
    out = out.merge(wins, on=["series_id", "team"], how="left")
    placed = out["series_id"].notna()
    out["series_wins"] = out["series_wins"].where(~placed, out["series_wins"].fillna(0))
    out["series_losses"] = out["series_maps"] - out["series_wins"]
    for column in ["series_maps", "series_wins", "series_losses"]:
        out[column] = out[column].astype("Int64")
    out["map_number"] = out["map_number"].astype("Int64")
    if len(out) != len(players):
        raise ValueError("Adding series changed the number of rows")
    return out


def report_series(players: pd.DataFrame) -> None:
    """Print how many series there are of each format (so a surprise shows up in the run output)."""
    series = players.drop_duplicates("series_id").dropna(subset=["series_id"])
    counts = series["series_format"].fillna("unknown").value_counts()
    print("Series found: " + ", ".join(f"{n} {fmt}" for fmt, n in counts.items()))
    unplaced = int(players["series_id"].isna().sum())
    if unplaced:
        print(f"Note: {unplaced} player rows couldn't be placed in a series")
