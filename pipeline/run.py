"""Run the whole pipeline: download -> clean -> add new games -> series -> opponents -> JSON.

    python pipeline/run.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # so `import config` works from anywhere

import build
import clean
import config
import download
import new_games
import series
import years


def main() -> None:
    paths = download.download_all(config.THIS_YEAR)  # skips files already in data/raw/
    raw = clean.load_raw(list(paths.values()))
    players = clean.clean_players(raw)
    players = new_games.add_new_games(players)  # from Leaguepedia, at most once a day
    players = years.keep_years(players, config.THIS_YEAR)
    print(f"{len(players)} player rows, {players['gameid'].nunique()} games")
    clean.report_leagues(players)
    players = series.add_series(players)
    series.report_series(players)
    players = clean.attach_opponents(players)
    missing = int(players["opp_player_id"].isna().sum())
    if missing:
        print(f"Note: {missing} player rows have no opponent in the same role")
    shown = years.years_in(players)
    files = [path.name for year, path in paths.items() if year in shown]
    build.build_all(players, config.OUTPUT_DIR, files, shown)


if __name__ == "__main__":
    main()
