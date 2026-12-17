# LoL Pro Stats

A free website with League of Legends **pro play** stats: recent games per player, champion stats,
head-to-head records, domestic vs international splits, tournament pages and a simple projection tool.

A Python job runs once a day, downloads match data from [Oracle's Elixir](https://oracleselixir.com),
and turns it into small JSON files. A static React site reads those files. Hosted free on GitHub Pages.

Data from Oracle's Elixir (oracleselixir.com). Game data © Riot Games. Not endorsed by Riot Games.

## Run it locally

One-time setup:
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r pipeline/requirements.txt
cd site && npm install
```

Every time:
```bash
cd site && npm run dev        # site at http://localhost:5173
```

Later phases add `python pipeline/run.py` (build the data) and `pytest pipeline/tests`.

See `CLAUDE.md` for the design and `PROGRESS.md` for the build checklist.
