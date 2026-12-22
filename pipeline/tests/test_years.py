"""Tests for the turn of the year: which CSVs are needed, and which years the site shows. No network."""
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import config
import download
import years


@pytest.fixture
def raw_dir(tmp_path, monkeypatch) -> Path:
    """An empty data/raw/, a Drive folder with no files, and tiny files counting as complete."""
    monkeypatch.setattr(config, "RAW_DIR", tmp_path)
    monkeypatch.setattr(download, "MIN_BYTES", 10)
    monkeypatch.setattr(download, "PAUSE_SECONDS", 0)
    monkeypatch.setattr(download, "list_drive_files", lambda: {})
    return tmp_path


def save_csv(folder: Path, *file_years: int) -> None:
    for year in file_years:
        (folder / config.csv_name(year)).write_text("a complete file")


def drive_answers(monkeypatch, year: int, text: str | None) -> list[str]:
    """Put `year` on Drive. Downloading it writes `text`, or is refused when None. Returns the tries made."""
    tries: list[str] = []

    def fake_download(id: str, output: str, quiet: bool) -> None:
        tries.append(id)
        if text is None:
            raise RuntimeError("Too many users have viewed or downloaded this file recently")
        Path(output).write_text(text)

    monkeypatch.setattr(download, "list_drive_files", lambda: {config.csv_name(year): "file-id"})
    monkeypatch.setattr(download.gdown, "download", fake_download)
    return tries


# ---- which files we need ----

def test_1_january_carries_on_without_the_new_years_csv(raw_dir, capsys):
    save_csv(raw_dir, 2025, 2026)
    assert list(download.download_all(2027)) == [2025, 2026]
    assert "No CSV for 2027, carrying on" in capsys.readouterr().out


def test_drive_out_of_reach_does_not_stop_us(raw_dir, monkeypatch):
    save_csv(raw_dir, 2025, 2026)
    def no_connection():
        raise ConnectionError("no internet")
    monkeypatch.setattr(download, "list_drive_files", no_connection)
    assert list(download.download_all(2027)) == [2025, 2026]


@pytest.mark.parametrize("answer", [None, "tiny"])
def test_this_years_csv_is_tried_once_and_leaves_no_broken_file(raw_dir, monkeypatch, answer):
    save_csv(raw_dir, 2025, 2026)
    tries = drive_answers(monkeypatch, 2027, answer)
    assert list(download.download_all(2027)) == [2025, 2026]
    assert len(tries) == 1
    assert len(list(raw_dir.iterdir())) == 2  # only the two files we had


def test_this_years_csv_is_used_when_drive_gives_it(raw_dir, monkeypatch):
    save_csv(raw_dir, 2025, 2026)
    drive_answers(monkeypatch, 2027, "a complete file")
    paths = download.download_all(2027)
    assert list(paths) == [2025, 2026, 2027]
    assert paths[2027] == raw_dir / config.csv_name(2027) and paths[2027].exists()


def test_last_years_csv_is_a_must(raw_dir):
    save_csv(raw_dir, 2025)
    with pytest.raises(download.DownloadError, match="2026"):
        download.download_all(2027)


def test_the_year_before_last_is_never_downloaded(raw_dir):
    save_csv(raw_dir, 2025, 2026)
    assert list(download.download_all(2026)) == [2025, 2026]  # no 2024, and no complaint


# ---- which years the site shows ----

def games(**per_year: int) -> pd.DataFrame:
    """games(y2026=3) = three games in 2026, two player rows each."""
    rows = [{"gameid": f"{name}-{i}", "date": f"{name[1:]}-03-01 10:00:00"}
            for name, count in per_year.items() for i in range(count) for _ in range(2)]
    return pd.DataFrame(rows)


def test_the_oldest_year_stays_until_this_year_has_enough_games():
    kept = years.keep_years(games(y2025=4, y2026=4, y2027=2), 2027, enough=3)  # 2 games, but 4 player rows
    assert years.years_in(kept) == [2025, 2026, 2027]


def test_the_oldest_year_goes_once_this_year_has_enough_games():
    kept = years.keep_years(games(y2025=4, y2026=4, y2027=3), 2027, enough=3)
    assert years.years_in(kept) == [2026, 2027]


def test_no_games_at_all_yet_this_year():
    assert years.years_in(years.keep_years(games(y2025=4, y2026=4), 2027, enough=3)) == [2025, 2026]


def test_games_count_by_the_day_they_were_played():
    late = games(y2025=4, y2026=4)
    late["year"] = 2027  # Oracle's Elixir files some late-2026 games under the 2027 season
    assert years.years_in(years.keep_years(late, 2027, enough=3)) == [2025, 2026]


def test_stops_when_the_oldest_year_is_needed_but_missing():
    with pytest.raises(SystemExit, match="2025 should still be on the site"):
        years.keep_years(games(y2026=4, y2027=1), 2027, enough=3)
