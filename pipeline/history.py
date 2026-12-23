"""Keep the match history in the private repo lol-stats-data.

    python pipeline/history.py load    # before run.py: private repo -> data/
    python pipeline/history.py save    # after run.py:  data/ -> private repo, then commit and upload

GitHub's computers start empty every day, so without this the daily job would have no old games.
The private repo has to be downloaded already, in a folder next to this one (config.HISTORY_DIR).
"""
import gzip
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

import config
from download import MIN_BYTES

CSV_PATTERN = "*_LoL_esports_match_data_from_OraclesElixir.csv"
GAMES, LAST_FETCH = "new_games.csv", "last_fetch.txt"  # these two belong together
MIN_SHARE = 0.9  # history only grows, so a file under 90% of its saved size means something went wrong
CHUNK = 1024 * 1024

# Who the commits are from: GitHub's own name for its automatic jobs
AUTHOR = ["-c", "user.name=github-actions[bot]",
          "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"]


class HistoryError(RuntimeError):
    """The history is missing, or saving would damage it."""


# ---- load: private repo -> data/ ----

def load(history: Path, raw_dir: Path, leaguepedia_dir: Path) -> None:
    """Fill data/ from the history. Never replaces something newer that's already there."""
    packed_files = sorted((history / "raw").glob(f"{CSV_PATTERN}.gz"))
    if not packed_files:
        raise HistoryError(f"No CSVs in {history / 'raw'}. Is lol-stats-data downloaded there?")
    raw_dir.mkdir(parents=True, exist_ok=True)
    for packed in packed_files:
        target = raw_dir / packed.stem  # the name without .gz
        if target.exists():
            print(f"{target.name}: already here, kept")
            continue
        unpack(packed, target)
        print(f"{target.name}: loaded")

    saved, ours = last_fetch(history / "leaguepedia"), last_fetch(leaguepedia_dir)
    if saved is None:
        raise HistoryError(f"No Leaguepedia games in {history / 'leaguepedia'}")
    if ours and ours >= saved:
        print("Leaguepedia games: ours are just as new, kept")
        return
    leaguepedia_dir.mkdir(parents=True, exist_ok=True)
    for name in (GAMES, LAST_FETCH):
        shutil.copyfile(history / "leaguepedia" / name, leaguepedia_dir / name)
    print(f"Leaguepedia games: loaded (last asked {saved})")


def last_fetch(folder: Path) -> datetime | None:
    """When Leaguepedia was last asked, or None if either of the two files is missing."""
    if not (folder / GAMES).exists() or not (folder / LAST_FETCH).exists():
        return None
    return datetime.fromisoformat((folder / LAST_FETCH).read_text().strip())


# ---- save: data/ -> private repo ----

def save(history: Path, raw_dir: Path, leaguepedia_dir: Path) -> list[str]:
    """Copy what changed into the history folder. Returns the changed files.

    Everything is checked before anything is written. A CSV we don't have here stays in the history.
    """
    if not (history / "raw").is_dir():
        raise HistoryError(f"No history in {history}. Is lol-stats-data downloaded there?")
    changed_csvs = []
    for csv in sorted(raw_dir.glob(CSV_PATTERN)):
        packed = history / "raw" / f"{csv.name}.gz"
        if packed.exists() and same_content(csv, packed):
            continue
        check_size(csv, max(MIN_BYTES, MIN_SHARE * unpacked_size(packed)))
        changed_csvs.append((csv, packed))

    saved, ours = last_fetch(history / "leaguepedia"), last_fetch(leaguepedia_dir)
    if ours is None:
        raise HistoryError(f"No Leaguepedia games in {leaguepedia_dir}. Did run.py finish?")
    if saved and ours < saved:
        raise HistoryError(f"The history is newer (last asked {saved}) than data/ ({ours}). Run load first.")
    saved_games = history / "leaguepedia" / GAMES
    check_size(leaguepedia_dir / GAMES, MIN_SHARE * saved_games.stat().st_size if saved else 1)

    for csv, packed in changed_csvs:
        pack(csv, packed)
    changed = [f"raw/{packed.name}" for _, packed in changed_csvs]
    if ours != saved:
        saved_games.parent.mkdir(exist_ok=True)
        for name in (GAMES, LAST_FETCH):
            shutil.copyfile(leaguepedia_dir / name, history / "leaguepedia" / name)
            changed.append(f"leaguepedia/{name}")
    return changed


def check_size(path: Path, least: float) -> None:
    size = path.stat().st_size
    if size < least:
        raise HistoryError(f"{path.name} is only {size:,} bytes, expected at least {least:,.0f}. Nothing was saved.")


def upload(history: Path) -> None:
    """Commit the history files and send them to GitHub. Never forces: if GitHub has something newer, it stops.

    Looks at the folder, not at what save() just changed, so running it again finishes a failed upload.
    """
    csvs = [f"raw/{path.name}" for path in sorted((history / "raw").glob(f"{CSV_PATTERN}.gz"))]
    git(history, "add", "--", *csvs, f"leaguepedia/{GAMES}", f"leaguepedia/{LAST_FETCH}")
    if git(history, "diff", "--cached", "--name-only"):
        asked = last_fetch(history / "leaguepedia")
        git(history, *AUTHOR, "commit", "--quiet", "-m", f"History up to {asked:%Y-%m-%d %H:%M} UTC")
    git(history, "push", "--quiet", "origin", "HEAD:main")
    print("History: GitHub is up to date")


def git(folder: Path, *command: str) -> str:
    done = subprocess.run(["git", "-C", str(folder), *command], capture_output=True, text=True)
    if done.returncode != 0:
        raise HistoryError(f"git failed in {folder}: {done.stderr.strip()}")
    return done.stdout.strip()


# ---- compressed files ----

def pack(source: Path, target: Path) -> None:
    unfinished = target.with_name(target.name + ".part")  # gets its real name only once it's complete
    with source.open("rb") as plain, gzip.open(unfinished, "wb", compresslevel=6) as packed:
        shutil.copyfileobj(plain, packed, CHUNK)
    unfinished.replace(target)


def unpack(source: Path, target: Path) -> None:
    unfinished = target.with_name(target.name + ".part")
    with gzip.open(source, "rb") as packed, unfinished.open("wb") as plain:
        shutil.copyfileobj(packed, plain, CHUNK)  # gzip notices a damaged file and stops with an error
    unfinished.replace(target)


def unpacked_size(packed: Path) -> int:
    """Size of the file inside, or 0 if there is none yet. A .gz file keeps it in its last 4 bytes."""
    return int.from_bytes(packed.read_bytes()[-4:], "little") if packed.exists() else 0


def same_content(plain: Path, packed: Path) -> bool:
    if plain.stat().st_size != unpacked_size(packed):
        return False
    with plain.open("rb") as a, gzip.open(packed, "rb") as b:
        while chunk := a.read(CHUNK):
            if chunk != b.read(CHUNK):
                return False
    return True


def main() -> None:
    if sys.argv[1:] not in (["load"], ["save"]):
        sys.exit("Use: python pipeline/history.py load   (or save)")
    folders = (config.HISTORY_DIR, config.RAW_DIR, config.LEAGUEPEDIA_DIR)
    try:
        if sys.argv[1] == "load":
            load(*folders)
        else:
            changed = save(*folders)
            print("Changed:", ", ".join(changed) or "nothing")
            upload(config.HISTORY_DIR)
    except HistoryError as error:
        sys.exit(f"STOPPED: {error}")


if __name__ == "__main__":
    main()
