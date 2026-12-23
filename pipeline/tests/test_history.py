"""Tests for loading and saving the match history. Made-up files, and a local folder instead of GitHub."""
import gzip
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import history

CSV_2025 = "2025_LoL_esports_match_data_from_OraclesElixir.csv"
CSV_2026 = "2026_LoL_esports_match_data_from_OraclesElixir.csv"
OLD, NEW = "2026-12-22T05:50:33", "2026-12-23T06:00:00"


def write_games(folder: Path, asked: str, games: str = "game\n" * 100) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "new_games.csv").write_text(games)
    (folder / "last_fetch.txt").write_text(asked + "\n")


@pytest.fixture
def folders(tmp_path, monkeypatch):
    """(history, raw, leaguepedia): a history with two CSVs and one Leaguepedia answer, and an empty data/."""
    monkeypatch.setattr(history, "MIN_BYTES", 10)
    saved = tmp_path / "lol-stats-data"
    (saved / "raw").mkdir(parents=True)
    for name in (CSV_2025, CSV_2026):
        (saved / "raw" / f"{name}.gz").write_bytes(gzip.compress(f"{name}\n".encode() * 100))
    write_games(saved / "leaguepedia", OLD)
    return saved, tmp_path / "data" / "raw", tmp_path / "data" / "leaguepedia"


def snapshot(folder: Path) -> dict[str, bytes]:
    return {str(p.relative_to(folder)): p.read_bytes() for p in folder.rglob("*") if p.is_file()}


def test_load_fills_an_empty_data_folder(folders):
    saved, raw, leaguepedia = folders
    history.load(*folders)
    assert (raw / CSV_2025).read_text() == f"{CSV_2025}\n" * 100
    assert sorted(p.name for p in raw.iterdir()) == [CSV_2025, CSV_2026]  # no half-finished files left
    assert (leaguepedia / "last_fetch.txt").read_text().strip() == OLD


def test_load_keeps_what_is_already_there(folders):
    _, raw, leaguepedia = folders
    raw.mkdir(parents=True)
    (raw / CSV_2026).write_text("mine")
    write_games(leaguepedia, NEW, "newer games")
    history.load(*folders)
    assert (raw / CSV_2026).read_text() == "mine"
    assert (leaguepedia / "new_games.csv").read_text() == "newer games"


def test_load_replaces_older_leaguepedia_games(folders):
    _, _, leaguepedia = folders
    write_games(leaguepedia, "2026-12-01T00:00:00", "older games")
    history.load(*folders)
    assert (leaguepedia / "new_games.csv").read_text() == "game\n" * 100


def test_load_stops_without_a_history(tmp_path):
    with pytest.raises(history.HistoryError, match="No CSVs"):
        history.load(tmp_path / "nothing", tmp_path / "raw", tmp_path / "leaguepedia")


def test_load_stops_on_a_damaged_csv(folders):
    saved, raw, _ = folders
    packed = saved / "raw" / f"{CSV_2025}.gz"
    packed.write_bytes(packed.read_bytes()[:-12])
    with pytest.raises(EOFError):
        history.load(*folders)
    assert not (raw / CSV_2025).exists()


def test_save_changes_nothing_when_nothing_is_new(folders):
    history.load(*folders)
    before = snapshot(folders[0])
    assert history.save(*folders) == []
    assert snapshot(folders[0]) == before


def test_save_writes_only_what_changed(folders):
    saved, raw, leaguepedia = folders
    history.load(*folders)
    (raw / CSV_2026).write_text(f"{CSV_2026}\n" * 120)
    write_games(leaguepedia, NEW, "game\n" * 110)
    changed = history.save(*folders)
    assert changed == [f"raw/{CSV_2026}.gz", "leaguepedia/new_games.csv", "leaguepedia/last_fetch.txt"]
    assert gzip.decompress((saved / "raw" / f"{CSV_2026}.gz").read_bytes()).decode() == f"{CSV_2026}\n" * 120
    assert (saved / "leaguepedia" / "last_fetch.txt").read_text().strip() == NEW


def test_save_keeps_a_csv_we_do_not_have_here(folders):
    saved, raw, _ = folders
    history.load(*folders)
    (raw / CSV_2025).unlink()
    history.save(*folders)
    assert (saved / "raw" / f"{CSV_2025}.gz").exists()


def test_save_adds_a_new_year(folders):
    saved, raw, _ = folders
    history.load(*folders)
    (raw / CSV_2026.replace("2026", "2027")).write_text("new year\n" * 10)
    assert history.save(*folders) == [f"raw/{CSV_2026.replace('2026', '2027')}.gz"]


@pytest.mark.parametrize("broken", ["csv", "games"])
def test_save_refuses_a_file_that_shrank_and_writes_nothing(folders, broken):
    saved, raw, leaguepedia = folders
    history.load(*folders)
    # The other file is fine and new: it must not be saved either
    (raw / CSV_2026).write_text(f"{CSV_2026}\n" * (50 if broken == "csv" else 120))
    write_games(leaguepedia, NEW, "game\n" * (50 if broken == "games" else 110))
    before = snapshot(saved)
    with pytest.raises(history.HistoryError, match="Nothing was saved"):
        history.save(*folders)
    assert snapshot(saved) == before


def test_save_refuses_to_go_back_in_time(folders):
    _, _, leaguepedia = folders
    history.load(*folders)
    write_games(leaguepedia, "2026-12-01T00:00:00")
    with pytest.raises(history.HistoryError, match="Run load first"):
        history.save(*folders)


# ---- upload ----

def run_git(folder: Path, *command: str) -> str:
    return subprocess.run(["git", "-C", str(folder), *command], check=True, capture_output=True, text=True).stdout.strip()


@pytest.fixture
def github(folders, tmp_path) -> Path:
    """A local stand-in for the repo on GitHub, which already has the history."""
    remote = tmp_path / "github.git"
    subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(remote)], check=True)
    run_git(folders[0], "init", "-q", "-b", "main")
    run_git(folders[0], "remote", "add", "origin", str(remote))
    history.upload(folders[0])
    return remote


def test_upload_sends_the_new_games_only(folders, github):
    saved, _, leaguepedia = folders
    history.load(*folders)
    write_games(leaguepedia, NEW, "game\n" * 110)
    (saved / "notes.txt").write_text("not part of the history")
    history.save(*folders)
    history.upload(saved)
    assert run_git(github, "show", "main:leaguepedia/last_fetch.txt") == NEW
    assert run_git(github, "diff", "--name-only", "main~1", "main").split() == [
        "leaguepedia/last_fetch.txt", "leaguepedia/new_games.csv"]
    assert run_git(github, "log", "-1", "--format=%s", "main") == "History up to 2026-12-23 06:00 UTC"


def test_upload_makes_no_empty_commit(folders, github):
    history.upload(folders[0])
    assert run_git(github, "rev-list", "--count", "main") == "1"


def test_upload_again_finishes_a_failed_one(folders, github, tmp_path):
    saved, _, leaguepedia = folders
    history.load(*folders)
    write_games(leaguepedia, NEW, "game\n" * 110)
    history.save(*folders)
    github.rename(tmp_path / "away")
    with pytest.raises(history.HistoryError, match="git failed"):
        history.upload(saved)
    (tmp_path / "away").rename(github)
    history.upload(saved)
    assert run_git(github, "show", "main:leaguepedia/last_fetch.txt") == NEW


def test_upload_never_overwrites_something_newer_on_github(folders, github, tmp_path):
    other = tmp_path / "other"
    subprocess.run(["git", "clone", "-q", str(github), str(other)], check=True)
    write_games(other / "leaguepedia", NEW, "from another computer")
    history.upload(other)
    newest = run_git(github, "rev-parse", "main")
    write_games(folders[0] / "leaguepedia", "2026-12-23T05:00:00", "game\n" * 105)
    with pytest.raises(history.HistoryError, match="git failed"):
        history.upload(folders[0])
    assert run_git(github, "rev-parse", "main") == newest
