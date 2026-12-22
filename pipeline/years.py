"""Decide which years the site shows: the current and the previous one, plus one more early in the year."""
import pandas as pd

import config


def years_in(players: pd.DataFrame) -> list[int]:
    """The calendar years the games were played in (not the season: some December games count for next season)."""
    return sorted(int(year) for year in players["date"].str[:4].unique())


def keep_years(players: pd.DataFrame, this_year: int, enough: int = config.ENOUGH_GAMES) -> pd.DataFrame:
    """Drop the year before last, but only once this year has enough games to stand without it."""
    games = players.loc[players["date"] >= f"{this_year}-01-01", "gameid"].nunique()
    oldest = this_year - 2
    if games >= enough:
        print(f"{this_year} has {games} games (enough is {enough}): showing {this_year - 1} and {this_year}")
        return players[players["date"] >= f"{this_year - 1}-01-01"].reset_index(drop=True)
    if oldest not in years_in(players):
        raise SystemExit(f"{this_year} has only {games} games, so {oldest} should still be on the site, but "
                         f"{config.csv_name(oldest)} is not in {config.RAW_DIR}. Not continuing.")
    print(f"{this_year} has {games} games (enough is {enough}): {oldest} stays on the site for now")
    return players[players["date"] >= f"{oldest}-01-01"].reset_index(drop=True)
