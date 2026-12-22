"""Download the yearly Oracle's Elixir CSVs from Google Drive into data/raw/."""
import time
from pathlib import Path

import gdown

import config

MIN_BYTES = 5_000_000  # a real year file is tens of MB; smaller means a bad download
RETRIES = 3
PAUSE_SECONDS = 20


class DownloadError(RuntimeError):
    """A year's CSV isn't on Drive, or Drive wouldn't give it to us."""


def list_drive_files() -> dict[str, str]:
    """Return {file name: Drive file id} for the folder, without downloading anything."""
    items = gdown.download_folder(
        id=config.DRIVE_FOLDER_ID, skip_download=True, quiet=True, use_cookies=False
    )
    return {Path(item.path).name: item.id for item in items}


def on_disk(year: int) -> Path | None:
    """The year's CSV if we already have a complete one."""
    path = config.RAW_DIR / config.csv_name(year)
    return path if path.exists() and path.stat().st_size >= MIN_BYTES else None


def download_year(year: int, tries: int = RETRIES) -> Path:
    """Download one year's CSV (skips it if it's already there, to be polite to Drive)."""
    if have := on_disk(year):
        print(f"{have.name}: already downloaded, skipping")
        return have

    name = config.csv_name(year)
    files = list_drive_files()
    if name not in files:
        raise DownloadError(f"{name} not found in the Drive folder. Found: {sorted(files)}")

    config.RAW_DIR.mkdir(parents=True, exist_ok=True)
    target = config.RAW_DIR / name
    unchecked = config.RAW_DIR / f"{name}.part"  # gets its real name only once we know it's complete
    for attempt in range(1, tries + 1):
        try:
            gdown.download(id=files[name], output=str(unchecked), quiet=False)
            if unchecked.exists() and unchecked.stat().st_size >= MIN_BYTES:
                return unchecked.replace(target)
            print(f"Attempt {attempt}: file missing or too small")
        except Exception as error:  # gdown raises several error types
            print(f"Attempt {attempt} failed: {error}")
        unchecked.unlink(missing_ok=True)
        if attempt < tries:
            time.sleep(PAUSE_SECONDS)
    raise DownloadError(f"Could not download {name} (tries: {tries}).")


def download_all(this_year: int) -> dict[int, Path]:
    """{year: CSV} for the years we can use, oldest first.

    - Last year's file is a must: without it the pipeline stops.
    - This year's file is a bonus. Early in January it doesn't exist yet, and Drive often refuses.
      Leaguepedia supplies those games (new_games.py), so we carry on without it.
    - The year before last is only used if we already have it (years.py decides if it's still shown).
    """
    paths = {}
    if oldest := on_disk(this_year - 2):
        paths[this_year - 2] = oldest
    paths[this_year - 1] = download_year(this_year - 1)
    try:
        paths[this_year] = download_year(this_year, tries=1)
    except Exception as error:  # not there yet, refused, or Drive can't be reached
        print(f"No CSV for {this_year}, carrying on without it: {error}")
    return paths


if __name__ == "__main__":
    for path in download_all(config.THIS_YEAR).values():
        print(path, f"{path.stat().st_size / 1e6:.1f} MB")
