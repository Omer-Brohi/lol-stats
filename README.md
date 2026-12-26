# LoL Pro Stats

A free website with League of Legends **pro play** stats: recent games per player, champion stats,
head-to-head records, domestic vs international splits, tournament pages and a simple projection tool.

A Python job runs once a day, downloads match data from [Oracle's Elixir](https://oracleselixir.com),
and turns it into small JSON files. A static React site reads those files. Hosted free on GitHub Pages.

Data from Oracle's Elixir (oracleselixir.com). Newer games from Leaguepedia, adapted for this site and used under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Game data © Riot Games.

LoL Pro Stats isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## Run it locally

One-time setup:
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r pipeline/requirements.txt
cd site && npm install
```

Every time:
```bash
cd site && npm run dev        # site at http://localhost:5173/lol-stats/
```

Build the data with `python pipeline/run.py` and then `npm run model` (in `site/`). Tests: `pytest pipeline/tests`
and `npm test` (in `site/`).

## Daily update

`.github/workflows/daily.yml` runs every day at 09:17 UTC on GitHub: tests, new games, build, deploy. To start it by
hand: **Actions** tab → **Daily update** → **Run workflow**.

- If a step fails, the last good site stays up and an issue called "Daily update failed" is opened (or gets a new
  comment). Close it once it's fixed.
- GitHub turns off a schedule after 60 days without activity in the repo, so after 45 days without a commit the
  workflow makes an empty one ("Keepalive: ..."). Run `git pull` before working on the code again after a long break.
  If the schedule was turned off anyway: **Actions** tab → **Daily update** → **Enable workflow**.

See `CLAUDE.md` for the design and `PROGRESS.md` for the build checklist.
