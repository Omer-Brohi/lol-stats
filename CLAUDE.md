# LoL Pro Stats — project guide for Claude

A free website for League of Legends **pro play** stats. A Python job runs once a day, downloads match data, and turns it into small JSON files. A static React site reads those files. Everything is hosted free on GitHub.

**Current status and the next task are in PROGRESS.md → Status. Read it first.** Phases 0 to 7 are done (0, 1, 2, 2.5, 2.6, 3, 4, 4.5, 4.6, 5, 6, 7): `pipeline/` and `site/` (router, search, player page with tabs, tournaments, Line Checker) exist. The daily workflow (`.github/workflows/daily.yml`) is part of Phase 8.

## GitHub remote (important)
The repo is https://github.com/Omer-Brohi/lol-stats. This Mac also has a second GitHub account (`brohidev`) saved, so the remote URL **must keep the username in it**: `https://Omer-Brohi@github.com/Omer-Brohi/lol-stats.git`. Don't change it to the plain URL, and never push as `brohidev`.

## Site address
- The live site will be at https://omer-brohi.github.io/lol-stats/ (once Pages is on). It sits in a `/lol-stats/` folder, so `base` in `site/vite.config.ts` is `/lol-stats/`, on this Mac too. If the repo is ever renamed, change `base` to match.
- In site code, never write a path that starts with `/`. Use `import.meta.env.BASE_URL` (as `data.ts` does), or the file won't be found on GitHub Pages.

## Private history repo (`lol-stats-data`)
- https://github.com/Omer-Brohi/lol-stats-data holds the CSVs (gzipped, `raw/`) and `data/leaguepedia/` (`leaguepedia/`), because GitHub's computers start empty every day. **It must stay private** (Oracle's Elixir gives no clear permission to redistribute). On this Mac it's `../lol-stats-data`, **next to** this folder, never inside it.
- `pipeline/history.py load` runs before `run.py`, `save` after it. `load` never replaces something newer. `save` checks everything first and stops if a file is under 90% of its saved size, and it never force-pushes.
- The daily job gets in with a **deploy key** that opens only that repo (read/write). Private half: the secret `HISTORY_DEPLOY_KEY` in `lol-stats`, plus `~/.ssh/lol-stats-data-deploy` on this Mac. Never print, open or commit it. If it leaks: delete the key on GitHub and make a new pair.

## Daily workflow (`.github/workflows/daily.yml`)
- Every day at 09:17 UTC, plus the "Run workflow" button. One run at a time. Four jobs, each with only the permissions it needs: `update` (build), `deploy` (Pages), `keepalive`, `report`.
- The deploy key is only used by the two checkouts of `lol-stats-data`. The first forgets it right away, so installed packages can't read it. The second, which can write, comes after the tests, the pipeline and the build have passed.
- The only upload is `site/dist`. **Never add an artifact or cache of `data/` or the history** (this repo is public), and never print their contents.
- `keepalive` makes an empty commit after 45 days without one, because GitHub turns schedules off after 60 quiet days. `report` opens a "Daily update failed" issue or comments on the open one.
- Actions are pinned to exact commits. To update one, use the commit of its new release tag and change the version comment too.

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
6. **Line Checker** (projection tool, a tab on the player page): pick a stat (K / D / A / CS), a line, Count by (per map or a series total) and optionally the opponent team and champion; type the sportsbook's Over / Under odds. Shows the expected value, P(Over), P(Under), P(exactly), the odds with the margin removed, the edge and a verdict (Lean Over / Lean Under / No Edge), plus a backtest calibration table.

## Tech stack (and why)
| Part | Choice | Why |
|---|---|---|
| Data source | **Oracle's Elixir** yearly CSVs | One file has every stat we need, and it's refreshed every 6 hours |
| Data pipeline | **Python 3.12 + pandas**, download with **gdown** | pandas is the standard tool for tables. gdown handles large Google Drive downloads |
| Website | **Vite + React + TypeScript**, `HashRouter`, plain CSS | Static site, so no server to pay for. TypeScript catches mistakes early |
| Tests | **pytest** (pipeline), **Vitest** (site) | The standard choice for each language |
| Daily update + hosting | **GitHub Actions** (daily cron) → **GitHub Pages** | Free, and everything lives on one account |

**No database.** The pipeline writes precomputed JSON files that ship with the site. At this data size that's simpler and faster than a database, and free databases tend to pause when idle.

**Second source:** the Leaguepedia Cargo API (`https://lol.fandom.com/api.php?action=cargoquery`). It works without logging in, but queries are capped (about 500 rows each) and throttled, and the content is CC BY-SA. Since Phase 8 it supplies every game newer than the CSVs (`pipeline/new_games.py`). It's also a later option for proper tournament names. Its `Tournaments` table marks international events with `Region = "International"`.

## Data source: Oracle's Elixir
- Public Google Drive folder ID: `1gLSw0RLjBbtaNy0dgnGQDAZOHIgCe-HH` (linked from https://oracleselixir.com/tools/downloads).
- One file per year: `YYYY_LoL_esports_match_data_from_OraclesElixir.csv`, about 100 MB for recent years. Refreshed every 6 hours, so **don't download more than once a day**.
- **12 rows per game**: 10 player rows plus 2 team rows. `position` is one of `top, jng, mid, bot, sup, team`. Team rows have `position == "team"`.
- Columns we use (**checked against the real 2025 and 2026 files, Dec 2026**: all present, 165 columns in total, we ignore most): `gameid, datacompleteness, league, year, split, playoffs, date, game, patch, side, position, playername, playerid, teamname, teamid, champion, result, kills, deaths, assists, total cs, gamelength`.
- `datacompleteness` can be `partial` (often LPL). K/D/A, champion and result are still there, but some columns are empty. Never assume every column is filled.
- **Google Drive may refuse script downloads** ("Too many users have viewed or downloaded this file recently"). This happened on the first try (Dec 2026). Listing the folder still works; the file download doesn't. See the Phase 8 note in PROGRESS.md.
- **Years on the site:** the current and the previous year. Early in a year the year before those stays too, until the current year has 5,000 games (`ENOUGH_GAMES` in `pipeline/config.py`, about half a season; owner's decision, Dec 2026). So 2025 leaves the site around the end of May 2027. Rule in `pipeline/years.py`, by the date a game was played.
- **Which CSVs are needed** (`download.py`): last year's is a must. This year's is a bonus, tried once per run: it doesn't exist in early January and Drive often refuses, and Leaguepedia supplies those games anyway. The oldest year's is never downloaded, so **keep the file**: if it should still be shown but is missing, the pipeline stops.
- **Attribution (must appear in the site footer, on every page):** "Data from Oracle's Elixir (oracleselixir.com). Newer games from Leaguepedia, adapted for this site and used under CC BY-SA 3.0. Game data © Riot Games. LoL Pro Stats isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc." The last two sentences are Riot's required wording: keep them word for word, never a short version.
- **No outside links on the site**, with one exception: the footer's credits (Oracle's Elixir, Leaguepedia, the CC BY-SA 3.0 licence). Their addresses are in `CREDIT_LINKS` in `site/src/lib/footer.ts`. Never sportsbook links, affiliate codes or ads. `site/scripts/links.test.ts` checks every file of the site and fails on any other link.

## Key definitions
- **Player identity:** use `playerid`. If it's empty, fall back to `playername`. Show the player's most recent name. A player may have changed names, but their `playerid` normally stays the same. Known exceptions: Oracle's Elixir gives a few people two ids (e.g. Taeyoon), and they show up as two players.
- **Leaguepedia games:** the CSVs win when both have a game (same Riot id, or the same two teams starting within 10 minutes). Each run asks again for the last 10 days, at most once per 20 hours. An unknown league or team leaves the game out; an unknown player is kept with the id `lp:<Leaguepedia page name>`. All unknown names are printed. Once `leaguepedia_map.json` knows a name, the stored games pick it up on the next run. Known difference: LPL CS can be 1 off.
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
    history.py         load / save the CSVs and Leaguepedia games in the private repo lol-stats-data
    clean.py           check columns, fix types, drop junk rows
    new_games.py       adds games newer than the CSVs from Leaguepedia; prints unknown names, never guesses
    series.py          group games into series: series id, map number, format (Bo1/Bo3/Bo5)
    years.py           which years the site shows (the oldest one leaves once the new year has enough games)
    build.py           write the JSON files
    run.py             runs all steps in order (CSVs → clean → add Leaguepedia games → pick years → series → JSON)
    leaguepedia.py     asks the Leaguepedia API politely (pages of 500, pauses, waits when told to)
    leaguepedia_map.json  Leaguepedia names → our league / team names and player ids (made by match_leaguepedia.py, committed)
    show_player.py     prints a player's last N games from the built JSON (for checking)
    analysis/          one-off scripts: dispersion.py (is Poisson enough? → no, negative binomial), match_leaguepedia.py (builds leaguepedia_map.json from games both sites have)
    tests/             pytest + a tiny fixture CSV (a few made-up games)
    requirements.txt
  site/                Vite + React + TypeScript
    src/pages/         HomePage, PlayerPage, TournamentsPage, TournamentPage
    scripts/model.ts   `npm run model`: builds teams.json + backtest.json from the player files with the site's own lib code (Node 24 runs .ts directly)
    scripts/links.test.ts  part of `npm test`: fails if the site links anywhere except the three footer credits
    src/components/    StatCards, GameChart, ChampionSection, H2HSection, CompareSection, CompareChart (plain SVG, no chart library), LineChecker, Footer (last updated + credits, on every page)
    src/lib/           types.ts, data.ts (fetching), recent.ts (search, averages), chart.ts (ranges, chart window, over/under line, hit rate), series.ts (series view: grouping, counted maps, bars), stats.ts (champion stats: grouping, sorting, top champions), h2h.ts (head-to-head: opponents faced, meetings, both sides' averages), compare.ts (compare two players: pairing bars, warnings), odds.ts (American / decimal odds, margin removal), projection.ts (Line Checker model: expected value, negative binomial chances, verdict), teams.ts (what each team gives up per role, rolling), backtest.ts (replay + scoring), lineChecker.ts (the tab's calculation), scope.ts (Domestic / International filter, domestic vs international summary), tabs.ts (player page tabs, in the URL as `?tab=`), tournaments.ts (tournament list filters + grouping, leaderboard), footer.ts (date text, the allowed credit links) (all with tests)
    public/data/       pipeline + `npm run model` output (gitignored)
  data/raw/            downloaded CSVs (gitignored)
  data/leaguepedia/    Leaguepedia's rows as they came (new_games.csv) + when we last asked (last_fetch.txt) (gitignored)
  .github/workflows/   daily.yml: tests → load history → pipeline → model → build → save history → deploy (see "Daily workflow")
```

## JSON output (the contract between the pipeline and the site)
Written to `site/public/data/`. If you change the shape, update this section and both sides in the same step.
- `meta.json`: `{ updatedAt, years, sourceFiles, rowCount }`. `years` = the calendar years with games on the site (2 or 3), `sourceFiles` = the CSVs used
- `players/index.json`: `[{ id, name, team, position, league, file }]`, used for search. `file` is the player's file name without `.json` (the `safeId`), used in site URLs
- `players/<safeId>.json`: `{ id, name, team, position, games: [...] }`. Each game has: `gameId, date, league, tournamentKey, isInternational, side, result, champion, kills, deaths, assists, cs, gameLength, opponentTeam, opponent: { id, name, champion, kills, deaths, assists, cs }, series: { id, map, format, maps, wins, losses }`. Games are sorted newest first. `result` is `1` for a win and `0` for a loss; `date` is Oracle's Elixir's `YYYY-MM-DD HH:MM:SS` text; `cs` and the other numbers can be `null` in partial games; `opponent` is `null` (and `opponentTeam` too) if no same-role opponent exists. `series` is `null` if the game couldn't be placed in a series; `format` is `"Bo1"`, `"Bo3"`, `"Bo5"` or `null` (unclear); `map` is the map number (1, 2, 3...); `maps` is how many maps the whole series had; `wins` / `losses` are the player's team's maps won / lost in the series. `series` is `null` if the game couldn't be placed in a series; `format` is `"Bo1"`, `"Bo3"`, `"Bo5"` or `null` (unclear); `map` is the map number (1, 2, 3...); `maps` is how many maps the whole series had; `wins` / `losses` are the player's team's maps won / lost in that series. A player with no real `playerid` gets the id `name:<playername>` and a hashed `safeId` (`n_` + 12 hex characters). A Leaguepedia player we don't know gets `lp:<page name>` and `lp_` + 12 hex characters. `gameId` is Riot's id, Oracle's Elixir's own (LPL), or `lp:<Leaguepedia game id>` for a Leaguepedia game with no Riot id.
- `tournaments/index.json`: `[{ key, name, league, year, split, playoffs, isInternational, startDate, endDate, games, teams }]`, newest first (`games` = maps). `tournaments/<key>.json`: the same fields plus `teamRecords: [{ name, mapWins, mapLosses, seriesWins, seriesLosses }]` and `players: [{ id, file, name, team, position, games: [{ gameId, date, result, champion, kills, deaths, assists, cs, opponentTeam, series }] }]` (slim games, same shapes as in the player files; `position` is the role played most there)
- `teams.json` (written by `npm run model`, not by Python): `{ updatedAt, window, teams: [{ name, league, lastDate, maps, roles: { top: { maps, kills, deaths, assists, cs }, … } }], leagues: { LCK: { top: { kills, deaths, assists, cs }, … } }, overall: { top: {…}, … } }`. Per team, what it **gives up** per map to each role (the stats of the player facing it) over its last `window` (20) maps. `league` is the team's **home league** (most-played non-international league in those maps; `null` = only international maps). `leagues` = each league's per-role average over its last 300 domestic maps; `overall` = all leagues combined. Only teams with a map in the last year. Known limit: a player's role is taken from their player file (latest role), so the rare role swap counts under the newer role.
- `backtest.json` (written by `npm run model`): `{ generatedAt, from, to, settings, stats: { kills: { map | maps12 | maps13: { predictions, lines, brier, brierNaive, logLossNB, logLossPoisson, buckets: [{ from, to, n, avgPredicted, hitRate }] } }, … } }`

`safeId` = `playerid` turned into a file-name-safe string (no colons or slashes).

Rule of thumb: the **pipeline cleans and reshapes**, and the **site computes** aggregates (averages, splits, H2H) in pure functions in `site/src/lib/`. That keeps the stats logic in one place, where it's easy to test.

## Projection method (Line Checker)
Code: `site/src/lib/projection.ts` (one copy of the model, used by the page and by `scripts/model.ts`).
- **Expected value per map** = blend × opponent factor × champion factor.
  - **Blend** = 30% recent form + 70% season average. Recent form = the last 10 maps, a map's weight halving every 5 maps back. Season = the average over the newest map's calendar year, mixed with the previous year's average counted as 10 extra maps (`seasonK`). So in January it's mostly last year's number, by summer almost only this year's, and it never jumps. The backtest picked 30% over 50% and 70%, and the mix over the old rule ("under 10 maps this year → the last 40 maps") for all four stats.
  - **Opponent factor** = (what the team gives up per map to that role over its last 20 maps) ÷ (its **home league's** average for that role), pulled toward 1.0 as if it had 20 extra average maps: `(n·ratio + 20) / (n + 20)`. The home league is used even at international events (an LPL team at Worlds is compared with LPL), because nearly all of a team's maps are against its own league. A team with only international maps is compared with all leagues combined.
  - **Champion factor** (optional) = the player's average on the champion pulled toward their overall average as if it had 10 extra average maps, ÷ overall average.
  - The page's Domestic / International and Format filters choose which of the player's maps the model learns from. Show (Last N) is ignored.
- **Distribution: negative binomial for all four stats** (variance = mean + mean²/r). Checked Dec 2026 on 2025 + 2026 data (`pipeline/analysis/dispersion.py`, 2,687 players with 10+ maps):

  | Stat | median variance ÷ mean | players over 1.2 | best r (true mean known) | r used, per map | r used, series (per map) |
  |---|---|---|---|---|---|
  | Kills | 1.98 | 90% | 3.2 | 3.0 | 2.4 |
  | Deaths | 1.24 | 56% | 11.3 | 8.1 | 5.5 |
  | Assists | 2.74 | 99% | 3.7 | 3.5 | 2.9 |
  | CS | 8.4 | 99% | 24 | 22.5 | 15.2 |

  Deaths are only mildly overdispersed, but the negative binomial still beat Poisson for them in both the dispersion check and the backtest (log-loss 0.569 vs 0.573 per map). r is about the same for every role (support kills are the exception at ~2.3), so one r per stat. The "r used" values are the ones that fit the backtest best (`npm run model -- --tune`). They're a bit smaller (wider) than the dispersion check's, because the expected value is itself an estimate.
- **Series totals**: expected = maps × per-map value; distribution = negative binomial with size maps × r (series). Maps of one series vary together a little, so deaths and CS use a smaller series r. Auto = maps 1+2 for a Bo3, maps 1-3 for a Bo5. Maps 1-3 on a Bo3 shows a warning (map 3 may not be played).
- **Odds**: American (sign, or 100+) or decimal (1-100). Implied = 1 ÷ decimal. Margin removed by scaling Over and Under to add up to 100%. On a whole-number line, "exactly" is a push, so the model's Over is compared as P(Over) ÷ (1 − P(exactly)).
- **Verdict**: Lean Over / Lean Under only with an edge of **4 points or more** and **15+ maps** behind the season average (this year's + the previous year's, in the filtered games; older maps don't count); otherwise No Edge with the reason. The sample size is always shown per year, with the newest map's date, and a note says so when there are under 10 maps from the newest year.
- **Backtest** (`npm run model`): every map since 1 January of the second year on the site (now 2026; the oldest year is only learned from, so the table never empties in January), and every Bo3 / Bo5 series (maps 1+2; maps 1-3 for Bo5), predicted using only earlier days, opponent factors included. Lines = the nearest .5 line ± 2 steps (step ≈ half a standard deviation). Result (22 Dec 2026, 86,607 maps): kills per map Brier 0.181 vs 0.199 for the naive "last 10 hit rate"; the model beats the naive rate for every stat and mode, and predicted 50-60% Over hit 56.6%. No historical odds exist in our data, so it tests the chances, not betting profit.
- The page must say: *"Estimates from past stats, not guarantees. For informational and entertainment purposes only. Not betting advice. 18+."* (top and bottom of the tab)

## Commands
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r pipeline/requirements.txt
python pipeline/run.py          # download + build JSON into site/public/data
python pipeline/history.py load # fill data/ from ../lol-stats-data (`git pull` there first)
python pipeline/history.py save # copy data/ back, commit and upload (normally only the daily job does this)
python pipeline/show_player.py Faker 5   # print a player's last 5 games from the built JSON
python pipeline/analysis/dispersion.py   # dispersion check (Poisson vs negative binomial)
python pipeline/analysis/match_leaguepedia.py   # rebuild leaguepedia_map.json, e.g. once a split (~20 min, needs the CSVs)
pytest pipeline/tests
cd site && npm install
npm run dev                     # local site at http://localhost:5173/lol-stats/
npm test                        # Vitest
npm run model                   # teams.json + backtest.json for the Line Checker (after run.py; ~15 s)
npm run model -- --tune         # also compare settings and fit r (prints only)
npm run build                   # production build into site/dist
```

## Coding rules
1. **Small steps.** Do one PROGRESS.md item, show it working, then tick it in PROGRESS.md.
2. **Readable over clever.** Short functions with clear names, plus type hints in Python and types in TS. Add a one-line comment where the *why* isn't obvious.
3. **Fail loudly on bad data.** If an expected column is missing or a file is suspiciously small, the pipeline stops with a clear error. **Never deploy empty or broken data.** The last good site stays live.
4. **Test the logic.** Pipeline cleaning, the H2H join, stats functions and projection math all get tests. Tests use the small fixture CSV, never the network.
5. **Never commit** raw CSVs, generated JSON, `.venv`, `node_modules` or secrets (`.gitignore` them). The only secret is the deploy key for `lol-stats-data` (see above); no API keys.
6. **Be polite to data sources.** Download at most once a day, retry with a pause, and set a clear User-Agent for any Leaguepedia calls.
7. **Stay free.** Don't add paid services. Respect GitHub's limits (Pages site under 1 GB, Actions minutes).
8. **No new dependency without a reason.** Say why it's needed and what it costs (size, learning).
9. **Handle the edges in the UI.** Players with under 5 games, partial-data games, name changes, and no matching opponent.
10. **Keep docs in sync.** If the stack, JSON contract, definitions or commands change, update this file in the same step.
