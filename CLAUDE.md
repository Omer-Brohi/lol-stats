# LoL Pro Stats — project guide for Claude

A free website for League of Legends **pro play** stats. A Python job runs once a day, downloads match data, and turns it into small JSON files. A static React site reads those files. Everything is hosted free on GitHub.

**Current status and the next task are in PROGRESS.md → Status. Read it first.** Phases 0, 1, 2, 2.5, 2.6, 3, 4, 4.5, 4.6, 5 and 6 are done: `pipeline/` and `site/` (router, search, player page with cards, chart, table and series view) exist. `pipeline/analysis/` and the workflow file are still plans for later phases.

## GitHub remote (important)
The repo is https://github.com/Omer-Brohi/lol-stats. This Mac also has a second GitHub account (`brohidev`) saved, so the remote URL **must keep the username in it**: `https://Omer-Brohi@github.com/Omer-Brohi/lol-stats.git`. Don't change it to the plain URL, and never push as `brohidev`.

## Who you're working with
The owner is a **beginner**. So:
- Work in small steps, one PROGRESS.md item at a time, and say what each step does in plain English.
- Explain any new term the first time it comes up (e.g. "JSON", "cron", "negative binomial").
- When something can be done several ways, pick the simplest one that works and say why in one or two sentences.
- After each step, tell the owner how to see it working (a command to run, a page to open).

## Features
1. **Player search**: last 5 and last 10 games, each with champion, kills, deaths, assists, CS, opponent team and opposing laner. Also a **series view** (Bo3 / Bo5 totals over maps 1+2, 1-3 or the full series, with a format filter).
2. **Champion stats**: per player and champion: games, win rate, average K/D/A, KDA ratio, CS.
3. **Head-to-head**: the player against the opposing player in the same role in each game (top vs top, jungle vs jungle…), with totals and a per-opponent record.
4. **Domestic vs international splits**: the same stats, split by domestic league vs international events.
5. **Tournament view**: games, team records and top players for one tournament.
6. **Projection tool**: expected kills, deaths and assists for an upcoming game, plus the chance of going over, under or exactly on a line the user types in.

## Tech stack (and why)
| Part | Choice | Why |
|---|---|---|
| Data source | **Oracle's Elixir** yearly CSVs | One file has every stat we need, and it's refreshed every 6 hours |
| Data pipeline | **Python 3.12 + pandas**, download with **gdown** | pandas is the standard tool for tables. gdown handles large Google Drive downloads |
| Website | **Vite + React + TypeScript**, `HashRouter`, plain CSS | Static site, so no server to pay for. TypeScript catches mistakes early |
| Tests | **pytest** (pipeline), **Vitest** (site) | The standard choice for each language |
| Daily update + hosting | **GitHub Actions** (daily cron) → **GitHub Pages** | Free, and everything lives on one account |

**No database.** The pipeline writes precomputed JSON files that ship with the site. At this data size that's simpler and faster than a database, and free databases tend to pause when idle.

**Backup source:** the Leaguepedia Cargo API (`https://lol.fandom.com/api.php?action=cargoquery`). It works without logging in, but queries are capped (about 500 rows each) and throttled, and the content is CC BY-SA. Don't use it in v1. It's the fallback if Google Drive downloads break, and a later option for proper tournament names. Its `Tournaments` table marks international events with `Region = "International"`.

## Data source: Oracle's Elixir
- Public Google Drive folder ID: `1gLSw0RLjBbtaNy0dgnGQDAZOHIgCe-HH` (linked from https://oracleselixir.com/tools/downloads).
- One file per year: `YYYY_LoL_esports_match_data_from_OraclesElixir.csv`, about 100 MB for recent years. Refreshed every 6 hours, so **don't download more than once a day**.
- **12 rows per game**: 10 player rows plus 2 team rows. `position` is one of `top, jng, mid, bot, sup, team`. Team rows have `position == "team"`.
- Columns we use (**checked against the real 2025 and 2026 files, Dec 2026**: all present, 165 columns in total, we ignore most): `gameid, datacompleteness, league, year, split, playoffs, date, game, patch, side, position, playername, playerid, teamname, teamid, champion, result, kills, deaths, assists, total cs, gamelength`.
- `datacompleteness` can be `partial` (often LPL). K/D/A, champion and result are still there, but some columns are empty. Never assume every column is filled.
- **Google Drive may refuse script downloads** ("Too many users have viewed or downloaded this file recently"). This happened on the first try (Dec 2026). Listing the folder still works; the file download doesn't. See the Phase 8 note in PROGRESS.md.
- Only download **the current year and the previous year** (set in `pipeline/config.py`).
- **Attribution (must appear in the site footer):** "Data from Oracle's Elixir (oracleselixir.com). Game data © Riot Games. Not endorsed by Riot Games."

## Key definitions
- **Player identity:** use `playerid`. If it's empty, fall back to `playername`. Show the player's most recent name. A player may have changed names, but their `playerid` stays the same.
- **Head-to-head opponent:** for a player row, the opponent is the row with the **same `gameid`, same `position`, other `side`**.
- **Opponent team:** the other `teamname` in the same `gameid`.
- **International vs domestic:** a game is international if its `league` is in `INTERNATIONAL_LEAGUES` in `pipeline/config.py`. Checked against the real data: `WLDs` (Worlds), `MSI`, `EWC`, `FST` (First Stand), `ASI`, `AC`, `DCGI`, `WSCI` (the last four judged from their team lists; `WSCI` is the least certain). Everything else is domestic. Every run, the pipeline **prints any league code it hasn't seen before**, so the list can be kept up to date.
- **Tournament:** `league` + `year` + `split` + `playoffs`. Its key is a URL-safe slug, e.g. `lck-2026-summer-playoffs`. `split` may be blank.
- **"Game"** means one map, not a whole series.
- **Series:** Oracle's Elixir has no series id, so `pipeline/series.py` builds one: same `league`, same two teams, `game` (map) numbers going 1, 2, 3... in a row and under 12 hours apart. The series id is the `gameid` of its first game. **Format** comes from the score: the winner has 1 map win = Bo1, 2 = Bo3, 3 = Bo5. A series with a missing map number or a level score (1-1) has format `null` and stays out of series view. Known limit: a Bo2 that ends 2-0 looks like a Bo3.

## Folder layout
```
lol-stats/
  CLAUDE.md, PROGRESS.md, README.md
  pipeline/            Python: download → clean → write JSON
    config.py          years, folder ID, international league list
    download.py        fetch CSVs from Google Drive
    clean.py           check columns, fix types, drop junk rows
    series.py          group games into series: series id, map number, format (Bo1/Bo3/Bo5)
    build.py           write the JSON files
    run.py             runs all steps in order
    show_player.py     prints a player's last N games from the built JSON (for checking)
    analysis/          one-off scripts (e.g. the dispersion check for projections)
    tests/             pytest + a tiny fixture CSV (a few made-up games)
    requirements.txt
  site/                Vite + React + TypeScript
    src/pages/         HomePage, PlayerPage, TournamentsPage, TournamentPage (later: ProjectionPage, ...)
    src/components/    StatCards, GameChart, ChampionSection, H2HSection, CompareSection, CompareChart (plain SVG, no chart library)
    src/lib/           types.ts, data.ts (fetching), recent.ts (search, averages), chart.ts (ranges, chart window, over/under line, hit rate), series.ts (series view: grouping, counted maps, bars), stats.ts (champion stats: grouping, sorting, top champions), h2h.ts (head-to-head: opponents faced, meetings, both sides' averages), compare.ts (compare two players: pairing bars, warnings), projection.ts, scope.ts (Domestic / International filter, domestic vs international summary), tabs.ts (player page tabs, in the URL as `?tab=`), tournaments.ts (tournament list filters + grouping, leaderboard) (all with tests)
    public/data/       pipeline output (gitignored)
  data/raw/            downloaded CSVs (gitignored)
  .github/workflows/   daily.yml: pipeline → build → deploy
```

## JSON output (the contract between the pipeline and the site)
Written to `site/public/data/`. If you change the shape, update this section and both sides in the same step.
- `meta.json`: `{ updatedAt, years, sourceFiles, rowCount }`
- `players/index.json`: `[{ id, name, team, position, league, file }]`, used for search. `file` is the player's file name without `.json` (the `safeId`), used in site URLs
- `players/<safeId>.json`: `{ id, name, team, position, games: [...] }`. Each game has: `gameId, date, league, tournamentKey, isInternational, side, result, champion, kills, deaths, assists, cs, gameLength, opponentTeam, opponent: { id, name, champion, kills, deaths, assists, cs }, series: { id, map, format, maps, wins, losses }`. Games are sorted newest first. `result` is `1` for a win and `0` for a loss; `date` is Oracle's Elixir's `YYYY-MM-DD HH:MM:SS` text; `cs` and the other numbers can be `null` in partial games; `opponent` is `null` (and `opponentTeam` too) if no same-role opponent exists. `series` is `null` if the game couldn't be placed in a series; `format` is `"Bo1"`, `"Bo3"`, `"Bo5"` or `null` (unclear); `map` is the map number (1, 2, 3...); `maps` is how many maps the whole series had; `wins` / `losses` are the player's team's maps won / lost in the series. `series` is `null` if the game couldn't be placed in a series; `format` is `"Bo1"`, `"Bo3"`, `"Bo5"` or `null` (unclear); `map` is the map number (1, 2, 3...); `maps` is how many maps the whole series had; `wins` / `losses` are the player's team's maps won / lost in that series. A player with no real `playerid` gets the id `name:<playername>` and a hashed `safeId` (`n_` + 12 hex characters).
- `tournaments/index.json`: `[{ key, name, league, year, split, playoffs, isInternational, startDate, endDate, games, teams }]`, newest first (`games` = maps). `tournaments/<key>.json`: the same fields plus `teamRecords: [{ name, mapWins, mapLosses, seriesWins, seriesLosses }]` and `players: [{ id, file, name, team, position, games: [{ gameId, date, result, champion, kills, deaths, assists, cs, opponentTeam, series }] }]` (slim games, same shapes as in the player files; `position` is the role played most there)
- `teams.json`: per team, the K/D/A it gives up to each role per game, plus league averages (used by the projection)

`safeId` = `playerid` turned into a file-name-safe string (no colons or slashes).

Rule of thumb: the **pipeline cleans and reshapes**, and the **site computes** aggregates (averages, splits, H2H) in pure functions in `site/src/lib/`. That keeps the stats logic in one place, where it's easy to test.

## Projection method
- **Per map.** The expected value is a blend of the player's last-10-game average and season average, adjusted by how much the opponent team gives up to that role compared with the league average (from `teams.json`). Assume the opponent's laner, so the user only picks the player and the opponent team.
- **Distribution:** decide this from the data, not by assumption. In `pipeline/analysis/`, check whether kills, deaths and assists are **overdispersed**, meaning their variance is clearly bigger than their mean. If a stat is, use a **negative binomial** for it. Otherwise use **Poisson**. Write down the result and the numbers here once the check is done. (Assists are expected to need the negative binomial. Kills and deaths must be tested.)
- **Output:** expected value, P(over), P(under), and P(exactly the line) when the line is a whole number.
- Champion-specific adjustment and series totals come in a **later phase** (see PROGRESS.md).
- The page must say: *"Estimates from past stats. Not betting advice."*

## Commands
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r pipeline/requirements.txt
python pipeline/run.py          # download + build JSON into site/public/data
python pipeline/show_player.py Faker 5   # print a player's last 5 games from the built JSON
pytest pipeline/tests
cd site && npm install
npm run dev                     # local site at http://localhost:5173
npm test                        # Vitest
npm run build                   # production build into site/dist
```

## Coding rules
1. **Small steps.** Do one PROGRESS.md item, show it working, then tick it in PROGRESS.md.
2. **Readable over clever.** Short functions with clear names, plus type hints in Python and types in TS. Add a one-line comment where the *why* isn't obvious.
3. **Fail loudly on bad data.** If an expected column is missing or a file is suspiciously small, the pipeline stops with a clear error. **Never deploy empty or broken data.** The last good site stays live.
4. **Test the logic.** Pipeline cleaning, the H2H join, stats functions and projection math all get tests. Tests use the small fixture CSV, never the network.
5. **Never commit** raw CSVs, generated JSON, `.venv`, `node_modules` or secrets (`.gitignore` them). This project needs no secrets or API keys.
6. **Be polite to data sources.** Download at most once a day, retry with a pause, and set a clear User-Agent for any Leaguepedia calls.
7. **Stay free.** Don't add paid services. Respect GitHub's limits (Pages site under 1 GB, Actions minutes).
8. **No new dependency without a reason.** Say why it's needed and what it costs (size, learning).
9. **Handle the edges in the UI.** Players with under 5 games, partial-data games, name changes, and no matching opponent.
10. **Keep docs in sync.** If the stack, JSON contract, definitions or commands change, update this file in the same step.
