"""TEMPORARY (Phase 8, step 1): can GitHub's computers reach our two data sources?

    python pipeline/probe_access.py leaguepedia
    python pipeline/probe_access.py drive

Run by .github/workflows/check-access.yml. Delete both files once we have the answer.
"""
import sys
import tempfile
import time
from datetime import date, timedelta
from pathlib import Path

import requests  # comes with gdown

API = "https://lol.fandom.com/api.php"
USER_AGENT = "lol-stats-pipeline/1.0"
PAGES = 3  # a few pages, because the speed limit only shows up after more than one
PAGE_SIZE = 500
PAUSE_SECONDS = 5
RATE_LIMIT_WAIT = 60


def notice(text: str, level: str = "notice") -> None:
    """Print a line that GitHub also shows on the run's summary page."""
    print(f"::{level}::{text}", flush=True)


def fetch_page(offset: int, since: str) -> dict:
    params = {
        "action": "cargoquery", "format": "json", "limit": PAGE_SIZE, "offset": offset,
        "tables": "ScoreboardPlayers=SP,ScoreboardGames=SG", "join_on": "SP.GameId=SG.GameId",
        "fields": "SP.Link=link,SP.Champion=champion,SP.Kills=kills,SG.DateTime_UTC=date",
        "where": f"SG.DateTime_UTC >= '{since}'", "order_by": "SG.DateTime_UTC,SP.GameId,SP.Role_Number,SP.Side",
    }
    try:
        response = requests.get(API, params=params, headers={"User-Agent": USER_AGENT}, timeout=60)
        response.raise_for_status()
        return response.json()
    except requests.RequestException as error:  # blocked, timed out, or a web page instead of data
        raise SystemExit(f"::error::Leaguepedia can't be reached: {str(error)[:200]}")


def check_leaguepedia() -> None:
    since = (date.today() - timedelta(days=30)).isoformat()
    total, waits = 0, 0
    for page in range(PAGES):
        answer = fetch_page(page * PAGE_SIZE, since)
        if answer.get("error", {}).get("code") == "ratelimited":
            waits += 1
            time.sleep(RATE_LIMIT_WAIT)
            answer = fetch_page(page * PAGE_SIZE, since)
        if "cargoquery" not in answer:
            raise SystemExit(f"::error::Leaguepedia refused: {str(answer)[:200]}")
        rows = len(answer["cargoquery"])
        total += rows
        print(f"Page {page + 1}: {rows} rows", flush=True)
        if rows < PAGE_SIZE:
            break
        time.sleep(PAUSE_SECONDS)
    if total == 0:
        raise SystemExit("::error::Leaguepedia answered, but with no rows")
    notice(f"Leaguepedia works from here: {total} rows, told to slow down {waits} time(s)")


def check_drive() -> None:
    """One normal download try. A refusal is expected, so it is a warning and not a failure."""
    import gdown
    import config
    import download

    name = config.csv_name(config.YEARS[-1])
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / name
        try:
            gdown.download(id=download.list_drive_files()[name], output=str(target), quiet=True, use_cookies=False)
            size = target.stat().st_size if target.exists() else 0
            if size < download.MIN_BYTES:
                raise ValueError(f"file is only {size} bytes")
        except Exception as error:  # gdown raises several error types
            reason = " ".join(str(error).split())[:200]
            notice(f"Google Drive refused ({type(error).__name__}): {reason}", "warning")
            return
    notice(f"Google Drive works from here: {name}, {size / 1e6:.0f} MB")


if __name__ == "__main__":
    checks = {"leaguepedia": check_leaguepedia, "drive": check_drive}
    if len(sys.argv) != 2 or sys.argv[1] not in checks:
        raise SystemExit("Usage: python pipeline/probe_access.py leaguepedia|drive")
    checks[sys.argv[1]]()
