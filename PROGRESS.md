# Build progress

Tick items as they're finished (`- [x]`). Do them in order. Update the Status section at the end of every session.

## Status (last updated 2026-12-16)
**Done:** Phase 0 except the GitHub items. Git repo + `.gitignore`, Python 3.12 venv with pandas/gdown/pytest, Vite + React + TS app in `site/` (`npm run dev` shows the starter page), README.

**Broken:** Nothing.

**Waiting on the owner:** create a GitHub account and a **public** repo, then push the first commit (see the last two Phase 0 items).

**Not verified yet (check in Phase 1):**
- The Oracle's Elixir column names in CLAUDE.md are from memory. Compare them with the real CSV header.
- The international league codes `EWC` and `FST` are guesses.
- Downloading the Drive files with a script (gdown) hasn't been tried.

**Next session: do exactly this**
1. Finish the GitHub items below, then push.
2. Start Phase 1 (`config.py` first).

## Phase 0 — Setup
- [ ] Create a GitHub account (if needed) and a **public** repo (free GitHub Pages needs public)
- [x] `git init` here, add `.gitignore` (`.venv/`, `node_modules/`, `data/raw/`, `site/public/data/`, `site/dist/`, `.DS_Store`)
- [x] Install Python 3.12 and Node.js LTS. Check with `python3 --version` and `node --version`
- [x] Create `pipeline/` with `requirements.txt` (pandas, gdown, pytest) and a venv
- [x] Create the Vite + React + TypeScript app in `site/`. `npm run dev` shows the starter page
- [x] Add a short README.md (what this is, how to run it)
- [ ] First commit + push

## Phase 1 — Data pipeline
- [ ] `config.py`: years to load, Drive folder ID, first `INTERNATIONAL_LEAGUES` list
- [ ] `download.py`: download only the needed year files into `data/raw/`, with retry
- [ ] `clean.py`: check required columns exist (stop with a clear error if not), fix types, keep player rows
- [ ] Print all `league` codes found. Confirm the international list against them and flag any new code
- [ ] Build the H2H join: attach the same-position opponent from the other side of each game
- [ ] `build.py`: write `meta.json`, `players/index.json`, `players/<safeId>.json`
- [ ] Tiny fixture CSV (2–3 made-up games) + pytest tests for cleaning and the H2H join
- [ ] `run.py` runs everything end to end. Check one real player's JSON by eye against oracleselixir.com

## Phase 2 — Player search + recent games (feature 1)
- [ ] Router set up (`HashRouter`) with Home and Player pages
- [ ] Search box that filters `players/index.json` as you type (name and team)
- [ ] Player page: header (name, team, role, league)
- [ ] Last 5 / last 10 toggle: table of champion, K/D/A, CS, opponent team, opposing laner, result
- [ ] Averages row for the selected window
- [ ] Loading, "player not found" and "fewer than 5 games" states

## Phase 3 — Champion stats (feature 2)
- [ ] `stats.ts`: group games by champion → games, win rate, avg K/D/A, KDA ratio, avg CS (with tests)
- [ ] Champion table on the player page, sortable by games played

## Phase 4 — Head-to-head (feature 3)
- [ ] `stats.ts`: H2H totals: the player's averages vs their opponents' averages in the same games (with tests)
- [ ] H2H section: overall summary plus a per-opponent table (games, W/L, K/D/A for both sides)
- [ ] Click an opponent to see only the games against them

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
- [ ] Check the site size stays well under GitHub Pages' 1 GB limit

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
