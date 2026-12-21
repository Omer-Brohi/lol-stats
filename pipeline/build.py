"""Turn the cleaned player table into the JSON files the website reads."""
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd


def _clean(value):
    """Make a pandas value JSON-friendly: NA -> None, numpy numbers -> plain Python."""
    if pd.isna(value):
        return None
    return value.item() if hasattr(value, "item") else value


def _game(row) -> dict:
    opponent = None
    if _clean(row.opp_player_id) is not None:
        opponent = {
            "id": _clean(row.opp_player_id), "name": _clean(row.opp_name),
            "champion": _clean(row.opp_champion), "kills": _clean(row.opp_kills),
            "deaths": _clean(row.opp_deaths), "assists": _clean(row.opp_assists),
            "cs": _clean(row.opp_cs),
        }
    # Series info (null when the game couldn't be placed in a series). format is null when unclear.
    series = None
    if _clean(row.series_id) is not None:
        series = {
            "id": row.series_id, "map": _clean(row.map_number), "format": _clean(row.series_format),
            "maps": _clean(row.series_maps), "wins": _clean(row.series_wins), "losses": _clean(row.series_losses),
        }
    return {
        "gameId": row.gameid, "date": row.date, "league": row.league,
        "tournamentKey": row.tournament_key, "isInternational": bool(row.is_international),
        "side": row.side, "result": _clean(row.result),  # 1 = win, 0 = loss
        "champion": row.champion, "kills": _clean(row.kills), "deaths": _clean(row.deaths),
        "assists": _clean(row.assists), "cs": _clean(row.cs), "gameLength": _clean(row.game_length),
        "opponentTeam": _clean(row.opp_team), "opponent": opponent, "series": series,
    }


def _write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build_players(players: pd.DataFrame) -> tuple[list[dict], dict[str, dict]]:
    """Return (search index, {safe_id: player file contents}). Games are newest first."""
    ordered = players.sort_values(["date", "gameid"], ascending=False, kind="stable")
    index, files = [], {}
    for safe_id, rows in ordered.groupby("safe_id", sort=False):
        latest = rows.iloc[0]  # newest game decides the name, team and role we show
        info = {"id": latest.player_id, "name": latest["name"], "team": latest["team"],
                "position": latest.position}
        index.append({**info, "league": latest.league, "file": safe_id})  # file = player file name, no .json
        files[safe_id] = {**info, "games": [_game(r) for r in rows.itertuples(index=False)]}
    index.sort(key=lambda p: p["name"].lower())
    return index, files


def _tournament_name(league: str, year: int, split, playoffs: bool) -> str:
    """e.g. "LCK 2026 Summer Playoffs" (a blank split is skipped)."""
    parts = [league, str(year), split if isinstance(split, str) else "", "Playoffs" if playoffs else ""]
    return " ".join(p for p in parts if p)


def _team_records(rows: pd.DataFrame) -> list[dict]:
    """Per team: maps won / lost, and series won / lost (only series with a clear format and winner)."""
    one_per_team_game = rows.drop_duplicates(["gameid", "team"])
    records = []
    for team, games in one_per_team_game.groupby("team"):
        wins = int((games["result"] == 1).sum())
        series = games.dropna(subset=["series_id"]).drop_duplicates("series_id")
        series = series[series["series_format"].notna()]
        records.append({
            "name": team, "mapWins": wins, "mapLosses": int(len(games) - wins),
            "seriesWins": int((series["series_wins"] > series["series_losses"]).sum()),
            "seriesLosses": int((series["series_wins"] < series["series_losses"]).sum()),
        })
    return sorted(records, key=lambda r: (-r["seriesWins"], r["seriesLosses"], -r["mapWins"], r["name"]))


def _tournament_game(row) -> dict:
    """The few fields the tournament leaderboard needs for one player in one map."""
    series = None
    if _clean(row.series_id) is not None:
        series = {"id": row.series_id, "map": _clean(row.map_number), "format": _clean(row.series_format),
                  "maps": _clean(row.series_maps), "wins": _clean(row.series_wins), "losses": _clean(row.series_losses)}
    return {"gameId": row.gameid, "date": row.date, "result": _clean(row.result), "champion": row.champion,
            "kills": _clean(row.kills), "deaths": _clean(row.deaths), "assists": _clean(row.assists),
            "cs": _clean(row.cs), "opponentTeam": _clean(row.opp_team), "series": series}


def build_tournaments(players: pd.DataFrame) -> tuple[list[dict], dict[str, dict]]:
    """Return (list for the tournaments page, {key: tournament file contents}). Index is newest first."""
    ordered = players.sort_values(["date", "gameid"], ascending=False, kind="stable")
    index, files = [], {}
    for key, rows in ordered.groupby("tournament_key", sort=False):
        first = rows.iloc[0]  # newest row: its league / year / split describe the tournament
        info = {
            "key": key, "league": first.league, "year": int(first.year),
            "split": first.split if isinstance(first.split, str) else "", "playoffs": bool(first.playoffs),
            "name": _tournament_name(first.league, first.year, first.split, first.playoffs),
            "isInternational": bool(first.is_international),
            "startDate": rows["date"].min()[:10], "endDate": rows["date"].max()[:10],
        }
        teams = _team_records(rows)
        player_list = []
        for safe_id, p_rows in rows.groupby("safe_id", sort=False):
            latest = p_rows.iloc[0]  # newest game decides team and name; the most-played role is the role
            player_list.append({
                "id": latest.player_id, "file": safe_id, "name": latest["name"], "team": latest.team,
                "position": p_rows["position"].value_counts().index[0],
                "games": [_tournament_game(r) for r in p_rows.itertuples(index=False)],
            })
        player_list.sort(key=lambda p: p["name"].lower())
        summary = {**info, "games": int(rows["gameid"].nunique()), "teams": len(teams)}
        index.append(summary)
        files[key] = {**summary, "teamRecords": teams, "players": player_list}
    index.sort(key=lambda t: (t["endDate"], t["key"]), reverse=True)
    return index, files


def build_all(players: pd.DataFrame, output_dir: Path, source_files: list[str], years: list[int]) -> None:
    index, files = build_players(players)
    if len(files) != players["safe_id"].nunique():
        raise ValueError("Player file count doesn't match the number of players")
    if players["safe_id"].groupby(players["player_id"]).nunique().max() != 1:
        raise ValueError("Two different player ids share one safeId (file-name clash)")

    # Remove the old player files first so players who vanished don't linger
    shutil.rmtree(output_dir / "players", ignore_errors=True)
    for safe_id, data in files.items():
        _write(output_dir / "players" / f"{safe_id}.json", data)
    _write(output_dir / "players" / "index.json", index)
    t_index, t_files = build_tournaments(players)
    shutil.rmtree(output_dir / "tournaments", ignore_errors=True)
    for key, data in t_files.items():
        _write(output_dir / "tournaments" / f"{key}.json", data)
    _write(output_dir / "tournaments" / "index.json", t_index)
    _write(output_dir / "meta.json", {
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "years": years, "sourceFiles": source_files, "rowCount": int(len(players)),
    })
    print(f"Wrote {len(files)} player files, {len(t_files)} tournament files, index.json and meta.json to {output_dir}")
