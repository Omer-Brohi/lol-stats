# Build progress

Tick items as they're finished (`- [x]`). Do them in order. Update the Status section at the end of every session.

## Status (last updated 2026-12-19)
**Done:** Phases 0, 1, 2 and 2.5. Phase 2.5 (visual upgrade) = the player page now has Last 5 / 10 / 20 / All, stat cards (avg K/D/A, KDA, win rate), a bar chart with a stat dropdown and an over/under line (green/red bars, "Over in 7 of 10"), and a table that shows 20 rows at a time with "Show more". No new library: the chart is plain SVG. 18 Vitest tests pass. Phase 2 = the site now has a `HashRouter`, a Home page with a search box (filters `players/index.json` by name and team as you type) and a Player page (header, Last 5 / Last 10 toggle, game table, averages row, loading / not-found / small-sample / partial-data messages). 8 Vitest tests (`cd site && npm test`) and 13 pytest tests pass. Phases 2 and 2.5 are committed and pushed.

**Broken / known problems:**
- Google Drive still refuses the script download (re-tested 2026-12-19 into a temp folder: all 3 tries got "Too many users have viewed or downloaded this file recently"). The CSVs in `data/raw/` were downloaded by hand in a browser. The `download.py` item in Phase 1 stays unticked; Phase 8 has an item for a plan (retry, keep last good data, Leaguepedia backup). Don't retest more than once a day.
- `WSCI` in `INTERNATIONAL_LEAGUES` is a judgment call from its team list, not confirmed.

**Good to know for Phase 3+:**
- JSON contract notes (also in CLAUDE.md): `result` is 1 = win, 0 = loss; `cs` and other numbers can be `null` in partial games; `opponent` can be `null`; players with no `playerid` have id `name:<name>` and a hashed file name. `players/index.json` entries now also have `file` (the player's file name without `.json`), which is what the site uses in URLs (`#/player/<file>`).
- Site code: `site/src/lib/` has `types.ts` (JSON shapes), `data.ts` (fetch helpers), `recent.ts` (search, last-N, averages; tested). Pages are in `site/src/pages/`. Averages skip `null` values instead of counting them as 0. New dependencies: `react-router-dom` (the router) and `vitest` (tests).
- Some names in the index have a leading space (data quirk), so the site trims them.
- Data quirks: some games are `partial` (about 8% of 2025 rows, 2% of 2026); a few `LCP` rows have `year` 2027.
- Output is ~83 MB of JSON (each player file ~20 KB, so the site loads only one at a time). Re-check size in Phase 9.
- `site/public/data/` is gitignored. In a fresh clone, run `python pipeline/run.py` (needs the CSVs in `data/raw/`) before `npm run dev`.

**Next session: do exactly this**
1. Do Phase 2.6 (series view) first. It isn't planned in detail yet, so add its section to this file before building it.
2. Then start Phase 3 (champion stats): `stats.ts` grouping by champion, with tests, then the table on the player page.
3. When Drive's quota has reset, try `download.py` again in a temp folder (at most once a day).

## Phase 0 — Setup
- [x] Create a GitHub account (if needed) and a **public** repo (free GitHub Pages needs public)
- [x] `git init` here, add `.gitignore` (`.venv/`, `node_modules/`, `data/raw/`, `site/public/data/`, `site/dist/`, `.DS_Store`)
- [x] Install Python 3.12 and Node.js LTS. Check with `python3 --version` and `node --version`
- [x] Create `pipeline/` with `requirements.txt` (pandas, gdown, pytest) and a venv
- [x] Create the Vite + React + TypeScript app in `site/`. `npm run dev` shows the starter page
- [x] Add a short README.md (what this is, how to run it)
- [x] First commit + push

## Phase 1 — Data pipeline
- [x] `config.py`: years to load, Drive folder ID, first `INTERNATIONAL_LEAGUES` list (checked against real data)
- [ ] `download.py`: download only the needed year files into `data/raw/`, with retry (written; folder listing works, but the first file download was refused by Drive's quota, so the CSVs were downloaded by hand in a browser. Re-tested 2026-12-19 in a temp folder: still refused by Drive)
- [x] `clean.py`: check required columns exist (stop with a clear error if not), fix types, keep player rows
- [x] Print all `league` codes found. Confirm the international list against them and flag any new code
- [x] Build the H2H join: attach the same-position opponent from the other side of each game
- [x] `build.py`: write `meta.json`, `players/index.json`, `players/<safeId>.json`
- [x] Tiny fixture CSV (2–3 made-up games) + pytest tests for cleaning and the H2H join
- [x] `run.py` runs everything end to end. Faker's last 5 games checked against Leaguepedia: they match (2026-12-18)

## Phase 2 — Player search + recent games (feature 1)
- [x] Router set up (`HashRouter`) with Home and Player pages
- [x] Search box that filters `players/index.json` as you type (name and team)
- [x] Player page: header (name, team, role, league)
- [x] Last 5 / last 10 toggle: table of champion, K/D/A, CS, opponent team, opposing laner, result
- [x] Averages row for the selected window
- [x] Loading, "player not found" and "fewer than 5 games" states

## Phase 2.5 — Visual upgrade (before Phase 3)
- [x] Game toggle: Last 5 / Last 10 / Last 20 / All (all games in our data, since 2025)
- [x] Table handles long lists: 20 rows at a time with a "Show more" button
- [x] Bar chart of the selected games, one bar per game, with a dropdown to switch between kills, deaths, assists and CS. "All" shows only the most recent 30 games (and says so)
- [x] Line box (e.g. 4.5): drawn as a horizontal line across the chart, bars green when over and red when under (grey when exactly on the line), hit rate such as "Over in 7 of 10". Each stat remembers its own line
- [x] Stat cards at the top: average K/D/A, KDA, win rate. Table stays below the chart
- [x] Pure helpers with tests in `site/src/lib/chart.ts` (range selection, chart window, line parsing, hit rate). No new library: the chart is plain SVG

## Phase 3 — Champion stats (feature 2)
- [ ] `stats.ts`: group games by champion → games, win rate, avg K/D/A, KDA ratio, avg CS (with tests)
- [ ] Champion table on the player page, sortable by games, win rate, kills, assists or KDA
- [ ] "Top champions" summary at the top of the champion section

## Phase 4 — Head-to-head (feature 3)
- [ ] `stats.ts`: H2H totals: the player's averages vs their opponents' averages in the same games (with tests)
- [ ] H2H section: overall summary plus a per-opponent table (games, W/L, K/D/A for both sides)
- [ ] Click an opponent to see only the games against them

## Phase 4.5 — Compare players
- [ ] Second search box on the player page to pick another player
- [ ] Show both players side by side over the same game range (Last 5 / 10 / 20 / All): stat cards, chart and top champions
- [ ] Handle edges: different numbers of games, different roles, same player picked twice

## Phase 5 — Domestic vs international (feature 4)
- [ ] Filter on the player page: All / Domestic / International, applied to every section above
- [ ] Side-by-side summary card comparing domestic and international averages
- [ ] Clear message when the player has no international games

## Phase 6 — Tournament view (feature 5)
- [ ] Pipeline writes `tournaments/index.json` and `tournaments/<key>.json` (+ tests)
- [ ] Tournament list page (filter by year and league)
- [ ] Tournament page: team W/L table, game list, top players by KDA (minimum games)
- [ ] Links between tournament, player and game pages

## Phase 7 — Projection tool v1 (feature 6)
- [ ] Pipeline writes `teams.json`: per team, K/D/A given up to each role per game, plus league averages
- [ ] **Dispersion check** (`pipeline/analysis/dispersion.py`): for kills, deaths and assists, compare variance and mean per player (players with 10+ games). Report the typical variance/mean ratio. If a stat is clearly overdispersed (ratio well above 1), use a **negative binomial** for it, otherwise **Poisson**. Write the result and numbers into CLAUDE.md → "Projection method"
- [ ] `projection.ts`: expected value (blend of last 10 + season, opponent adjustment), with tests
- [ ] `projection.ts`: P(over), P(under), P(exactly the line) using the distribution chosen above, with tests (e.g. probabilities sum to 1, known Poisson values)
- [ ] Projection page: pick player + opponent team, see expected K/D/A, type a line per stat, see the probabilities
- [ ] Show the inputs used (sample size, averages, adjustment) and the "Estimates from past stats. Not betting advice." note

## Phase 8 — Daily updates + free hosting
- [ ] **Plan for Drive blocking the script download** (it happened on the first try in Phase 1: "Too many users have viewed or downloaded this file recently"). GitHub Actions runs from shared cloud IPs, so this may hit the daily job often. Decide and build a plan before trusting the daily job, for example:
  - retry a few times with long pauses (e.g. 3 tries over a couple of hours), or try again at the next scheduled run
  - keep the last good data: if the download fails, the workflow stops and does **not** deploy, so yesterday's site stays live (never publish empty data). Maybe also cache the last good CSVs between runs (GitHub Actions cache) so a rebuild is possible without Drive
  - use the Leaguepedia Cargo API as a backup source (see CLAUDE.md; capped at ~500 rows per query, so it needs paging, and its columns differ)
  - make a failed download send a clear email/alert, but don't count it as "site broken"
- [ ] Vite `base` set to the repo name so the site works on GitHub Pages
- [ ] `.github/workflows/daily.yml`: daily cron + manual "Run workflow" button → run pipeline → run tests → build → deploy to Pages
- [ ] Workflow stops without deploying if the pipeline or tests fail, so the last good site stays up
- [ ] Turn on GitHub Pages (Source: GitHub Actions) and check the live URL
- [ ] Keepalive: GitHub turns off scheduled workflows after 60 days with no repo activity. Add a keepalive step and note it in the README
- [ ] Make sure GitHub emails you when a scheduled run fails
- [ ] Show "Data updated: <date>" from `meta.json` on every page

## Phase 9 — Polish
- [ ] Works well on a phone (tables scroll, tap targets big enough)
- [ ] Footer with Oracle's Elixir and Riot attribution
- [ ] Champion icons (optional, only from a free source that's OK to use)
- [ ] Basic page titles and a favicon
- [ ] Check the site size stays (Phase 1 output is ~83 MB of JSON in 4,095 player files, ~20 KB each; most of it is the opponent info repeated in every game. Fine for Pages, but re-check)

## Phase 10 — Projection v2
- [ ] **Optional champion adjustment:** a toggle to factor in the player's stats on the chosen champion. Blend toward their overall average when they have few games on it (e.g. weight by number of games). Add tests
- [ ] Series totals: projected K/D/A over a Bo3/Bo5 (sum over the likely number of maps)
- [ ] Backtest: replay past games, check whether "60% over" calls hit about 60% of the time, and show a simple calibration chart
- [ ] Re-check the dispersion choice with the latest season's data

## Later ideas (not committed)
- [ ] Leaguepedia for proper tournament names and as a backup data source
- [ ] Older seasons (load more years, maybe as separate archive files)
- [ ] Team pages
- [ ] Patch filter
