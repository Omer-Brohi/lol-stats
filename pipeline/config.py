"""Settings shared by every pipeline step."""
from datetime import date
from pathlib import Path

# Public Google Drive folder from oracleselixir.com/tools/downloads
DRIVE_FOLDER_ID = "1gLSw0RLjBbtaNy0dgnGQDAZOHIgCe-HH"

# The site shows the current and the previous year. Early in a year that would be too little, so the year
# before those two stays as well until the current year has this many games (about half a season).
THIS_YEAR = date.today().year
ENOUGH_GAMES = 5_000

# Folders (resolved from this file, so scripts work from any directory)
ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
LEAGUEPEDIA_DIR = ROOT / "data" / "leaguepedia"  # games newer than the CSVs
OUTPUT_DIR = ROOT / "site" / "public" / "data"
# The private repo lol-stats-data, next to this folder and never inside it (this repo is public)
HISTORY_DIR = ROOT.parent / "lol-stats-data"

# Checked against the real 2025 + 2026 files (teams from several regions play in each).
# WLDs=Worlds, MSI, EWC=Esports World Cup, FST=First Stand, ASI=Asia invitational,
# AC=Americas cup, DCGI=Demacia Cup global event, WSCI=academy/challenger world event.
# WSCI is the least certain (judged from its team list). Leaving it out later is a one-word change.
INTERNATIONAL_LEAGUES = {"WLDs", "MSI", "EWC", "FST", "ASI", "AC", "DCGI", "WSCI"}


# Every other league code seen in the 2025 + 2026 files. A code in neither set is "new" and gets printed.
KNOWN_DOMESTIC_LEAGUES = {
    "LPL", "LCK", "LCKC", "LAS", "EM", "LJL", "LFL", "LEC", "PCS", "PRM", "CD", "AL", "LCP",
    "NACL", "LVP SL", "NLC", "RL", "TCL", "LFL2", "HLL", "LTA S", "LTA N", "ROL", "HC", "EBL",
    "HM", "AM", "LPLOL", "NEXO", "LRN", "LRS", "VCS", "LIT", "HW", "DCup", "PRMP", "KeSPA Cup",
    "CT", "LTA", "CBLOL", "LCS", "LES", "NL", "CCWS", "WLRQ", "IC",
}

# Two years of data is ~100k player rows. Far fewer means a broken or partial file.
MIN_PLAYER_ROWS = 20_000


def csv_name(year: int) -> str:
    return f"{year}_LoL_esports_match_data_from_OraclesElixir.csv"
