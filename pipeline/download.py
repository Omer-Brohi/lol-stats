"""Download the yearly Oracle's Elixir CSVs from Google Drive into data/raw/."""
import time
from pathlib import Path

import gdown

import config

MIN_BYTES = 5_000_000  # a real year file is tens of MB; smaller means a bad download
RETRIES = 3
PAUSE_SECONDS = 20


def list_drive_files() -> dict[str, str]:
    """Return {file name: Drive file id} for the folder, without downloading anything."""
    items = gdown.download_folder(
        id=config.DRIVE_FOLDER_ID, skip_download=True, quiet=True, use_cookies=False
    )
    return {Path(item.path).name: item.id for item in items}


def download_year(year: int, force: bool = False) -> Path:
    """Download one year's CSV (skips it if it's already there, to be polite to Drive)."""
    config.RAW_DIR.mkdir(parents=True, exist_ok=True)
    target = config.RAW_DIR / config.csv_name(year)
    if target.exists() and target.stat().st_size >= MIN_BYTES and not force:
        print(f"{target.name}: already downloaded, skipping")
        return target

    files = list_drive_files()
    name = config.csv_name(year)
    if name not in files:
        raise SystemExit(f"{name} not found in the Drive folder. Found: {sorted(files)}")

    for attempt in range(1, RETRIES + 1):
        try:
            gdown.download(id=files[name], output=str(target), quiet=False)
            if target.exists() and target.stat().st_size >= MIN_BYTES:
                return target
            print(f"Attempt {attempt}: file missing or too small")
        except Exception as error:  # gdown raises several error types
            print(f"Attempt {attempt} failed: {error}")
        if attempt < RETRIES:
            time.sleep(PAUSE_SECONDS)
    raise SystemExit(f"Could not download {name} after {RETRIES} tries. Not continuing.")


def download_all(force: bool = False) -> list[Path]:
    return [download_year(year, force) for year in config.YEARS]


if __name__ == "__main__":
    for path in download_all():
        print(path, f"{path.stat().st_size / 1e6:.1f} MB")
