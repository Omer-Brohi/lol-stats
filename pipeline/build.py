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
    _write(output_dir / "meta.json", {
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "years": years, "sourceFiles": source_files, "rowCount": int(len(players)),
    })
    print(f"Wrote {len(files)} player files, index.json and meta.json to {output_dir}")
