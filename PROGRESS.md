# Build progress

Tick items as they're finished (`- [x]`). Do them in order. Update the Status section at the end of every session.

## Status (last updated 2026-12-21)
**Done:** Phase 6 (tournament view, committed and pushed) = pipeline `build_tournaments` in `build.py` (+ test), `lib/tournaments.ts` (+ test), `pages/TournamentsPage.tsx`, `pages/TournamentPage.tsx`, a "Tournaments" link in the top bar and a Tournament column in the player games table. 77 Vitest and 32 pytest tests pass. Note: Oracle's Elixir gives some late-2026 events the year 2027 (they list under 2027), and a Worlds "Playoffs" is a separate tournament from the Worlds group stage. Phase 5 (domestic vs international, committed and pushed as 7fb1f53) = new `lib/scope.ts` (+ test) and `components/ScopeSummary.tsx`. A "Games" row (All / Domestic / International) next to Show / Count by / Format filters the games before everything else, so the chart, table, cards, Champions, Head-to-head and Compare (both players) all follow it. The Overview tab starts with a Domestic vs International side-by-side (games, win rate, K/D/A, KDA; every map on record, not affected by the filters) and a warning under 10 international maps (or none). 70 Vitest tests pass. Phases 0, 1, 2, 2.5, 2.6, 3, 4, 4.5 and 4.6 (all committed and pushed). Phase 4.6 (player page tabs) = under the header, Show / Count by / Format and the stat cards (always visible) there are now four tabs: Overview (chart, line, games table), Champions, Head-to-head, Compare. The tab is in the URL (`#/player/faker?tab=h2h`, Overview has no `?tab`), each switch is a history step so Back works, and a tab is built the first time it opens and then only hidden, so the chart line, opponent and compare player survive switching. New `lib/tabs.ts` (+ test), no stats logic changed. 64 Vitest tests pass. Phase 4.5 (compare players, committed and pushed) = new `lib/compare.ts` (pairing bars, warnings, with tests), `components/CompareSection.tsx` (search, side-by-side cards and top champions) and `CompareChart.tsx` (grouped bars). `ChampionSection` now exports `TopChampionCards` and `StatCards` exports `seriesExtraCard`, both reused. 62 Vitest tests pass. Phase 4 (head-to-head, committed) = new `site/src/lib/h2h.ts` + `components/H2HSection.tsx` at the bottom of the player page: opponent dropdown, headline, both players' averages, chart with line, table of every meeting; follows Count by and Format. 56 Vitest tests pass. Phase 3 (champion stats, committed and pushed) = new `site/src/lib/stats.ts` (`championStats`, `sortChampions`, `topChampions`, with tests) and `components/ChampionSection.tsx`: three "Top champions" cards plus a table sortable by games, win rate, kills, assists or KDA with a "Min games" choice (1 / 3 / 5 / 10, default 3; it only filters the table, the top cards always use 3), placed between the chart and the game table. It is built from the same games as the game table, so Show / Count by / Format all apply. 45 Vitest tests pass. Phase 2.6 (series view) = the pipeline now groups games into series (new `pipeline/series.py`) and every game in the player JSON has a `series` object (id, map number, format, maps, wins, losses). The player page has a "Count by" row (Auto / Per map / Maps 1+2 / Maps 1-3 / Full series) and a format filter (All / Bo3 only / Bo5 only); in series modes each bar is one series and Last 5/10/20/All counts series. 32 Vitest tests and 31 pytest tests pass. Phase 2.6 is committed and pushed. Phase 2.5 (visual upgrade) = the player page now has Last 5 / 10 / 20 / All, stat cards (avg K/D/A, KDA, win rate), a bar chart with a stat dropdown and an over/under line (green/red bars, "Over in 7 of 10"), and a table that shows 20 rows at a time with "Show more". No new library: the chart is plain SVG. 18 Vitest tests pass. Phase 2 = the site now has a `HashRouter`, a Home page with a search box (filters `players/index.json` by name and team as you type) and a Player page (header, Last 5 / Last 10 toggle, game table, averages row, loading / not-found / small-sample / partial-data messages). 8 Vitest tests (`cd site && npm test`) and 13 pytest tests pass. Phases 2 and 2.5 are committed and pushed.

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

**Series facts (Phase 2.6):**
- Checked on real data (2025 + 2026): 4,660 Bo3, 1,497 Bo5, 3,155 Bo1 and 55 "unknown" series (a map missing from the data, or a level score like 1-1). Examples that match reality: Worlds 2025 final T1 3-2 KT Rolster (Bo5, 5 maps), MSI 2025 Gen.G 3-2 T1.
- Known limit: a **Bo2** that ends 2-0 looks like a Bo3 2-0 (format comes from the score only). Bo2s that end 1-1 become "unknown" and are left out. Mostly HLL.
- The player JSON grew from ~83 MB to ~104 MB because of the `series` object in every game. Re-check size in Phase 9.
- In series view the stat cards and table use every map of the series shown (not just the counted maps). "Last N" counts series.
- Per-map mode also respects the format filter (keeps only maps from Bo3 / Bo5 series).

**Next session: do exactly this**
1. Start Phase 7 (projection tool).
2. When Drive's quota has reset, try `download.py` again in a temp folder (at most once a day).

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

## Phase 2.6 — Series view (before Phase 3)
- [x] Pipeline `series.py`: series id per game (same league + same two teams, map numbers 1, 2, 3... in a row, under 12 hours apart), map number, format from the score (winner has 1 / 2 / 3 map wins = Bo1 / Bo3 / Bo5; unclear = null), series maps and the player's team's wins / losses. Checked against real Bo3 and Bo5 series. Tests in `pipeline/tests/test_series.py`
- [x] Pipeline writes a `series` object on every game in the player files
- [x] `site/src/lib/series.ts` (with tests): group maps into series, maps counted per mode, bars with status (ok / no map N / sat out / no data)
- [x] "Count by" option above the chart: Auto / Per map / Maps 1+2 / Maps 1-3 / Full series. Each bar is one series with the stat added up. Last 5 / 10 / 20 / All counts series. Line and hit rate work on series ("Over 9.5 in 6 of 10 series")
- [x] Auto = Bo3 → maps 1+2, Bo5 → maps 1-3. Bo1 and unclear-format series are left out of series view
- [x] Format filter: All formats / Bo3 only / Bo5 only
- [x] Maps 1-3 on a series with fewer than 3 maps: grey "no map 3" bar, left out of the hit rate (same for a map the player sat out)
- [x] Hover on a bar: "Bo5 vs Gen.G, won 3-1, maps 1-3"
- [x] When the chart shows fewer bars than selected (e.g. All), also show the hit rate across everything selected ("Over in 41 of 87 (47%) across all")
- [x] Series view: fourth stat card with the average total per series for the stat picked in the dropdown ("Avg kills, maps 1-3")

## Phase 3 — Champion stats (feature 2)
- [x] `stats.ts`: group games by champion → games, win rate, avg K/D/A, KDA ratio, avg CS (with tests)
- [x] Champion table on the player page, sortable by games, win rate, kills, assists or KDA, plus a Min games filter (1 / 3 / 5 / 10, default 3). It uses the same games as the game table, so it follows Show / Count by / Format (in series view: every map of the series shown)
- [x] "Top champions" summary at the top of the champion section: Most played, Best win rate, Best KDA (the two "best" cards need at least 3 games)

## Phase 4 — Head-to-head (feature 3)
- [x] `site/src/lib/h2h.ts` (with tests): list of opponents faced, games vs one opponent, the opponent's side as averages, meetings won / lost (per map, or per series by map score)
- [x] H2H section on the player page: pick an opposing player from a dropdown (most-faced first, with team and record), headline "Won 9 of 20 series against Zeka", both players' average K/D/A (+ KDA, CS), a bar chart with the over/under line for the player's stat, and a table of every meeting (date, series, both champions, both K/D/A and CS, winner)
- [x] Works with the series view: uses the page's Count by and Format choices (one meeting = one series in series modes). The Show (Last N) choice is ignored here on purpose, so all meetings show
- [ ] Optional later: a per-opponent table with every opponent's record at a glance (the dropdown label already shows games and W–L)

## Phase 4.5 — Compare players
- [x] "Compare with" search box on the player page (under Show / Count by / Format) to pick another player
- [x] Both players side by side with the page's Show / Count by / Format choices: stat cards (plus the series-average card), one chart with both players' bars next to each other (purple / orange, bars under the line are faded) with a shared stat dropdown and over/under line plus a hit rate per player, and top champions cards
- [x] Edges: different numbers of games (bars line up from each player's latest backwards, with a warning), different roles (warning), same player picked twice (message, nothing loaded; also caught by `id` in case of a different file), a player with no games under the choices (message for that side)

## Phase 4.6 — Player page tabs
- [x] Header, Show / Count by / Format and the stat cards stay at the top, always visible; the filters are shared by every tab
- [x] Tabs below them: Overview (chart, line, games table), Champions, Head-to-head, Compare
- [x] Selected tab in the URL (`?tab=champions`, `?tab=h2h`, `?tab=compare`; none = Overview). Each switch is a history step, so links and the Back button work; an unknown tab falls back to Overview
- [x] Switching tabs keeps the chart line, stat choice, picked opponent and compare player (tabs are hidden, not unmounted)
- [x] Narrow windows: option rows fill the width, tab bar scrolls if needed, smaller cards and table padding under 640px
- [x] `lib/tabs.ts` with a test. No stats logic changed

## Phase 5 — Domestic vs international (feature 4)
- [x] Filter on the player page: All / Domestic / International, applied to every section above
- [x] Side-by-side summary card comparing domestic and international averages
- [x] Clear message when the player has no international games (and a small-sample warning under 10 international maps)

## Phase 6 — Tournament view (feature 5)
- [x] Pipeline writes `tournaments/index.json` and `tournaments/<key>.json` (+ test). 355 tournaments, 52 MB in total, biggest file ~0.8 MB
- [x] Tournaments page (top bar link): filters Type (All / International / Domestic), Year, League; grouped by year (newest first), international leagues first in each year with an "International" badge
- [x] Tournament page: dates, teams table (series and map records), player leaderboard sortable by games, win rate, kills, deaths, assists, KDA, CS (click a header, click again to flip). Filters: role, min games (1 / 3 / 5 / 10, default 3), "Averages per" Per map / Auto / Maps 1+2 / Maps 1-3 / Full series
- [x] Links: leaderboard names go to the player page; the player's games table has a Tournament column linking to the tournament page
- [ ] Optional later: full game list per tournament (not built; the file only holds each player's maps)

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
- [ ] Make the player page's series-view explanation (the paragraph under Show / Count by / Format) collapsible, e.g. a short "What is series view?" toggle, so the top block is shorter in narrow windows
- [ ] Works well on a phone (tables scroll, tap targets big enough)
- [ ] Replace the chart's bar tooltips (plain SVG `<title>`, which is slow to appear and doesn't work on a phone) with a custom tooltip that shows right away on hover and opens on tap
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
