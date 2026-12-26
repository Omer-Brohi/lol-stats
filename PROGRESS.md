# Build progress

Tick items as they're finished (`- [x]`). Do them in order. Update the Status section at the end of every session.

## Status (last updated 2026-12-25)
**Latest:** The site is **live** at https://omer-brohi.github.io/lol-stats/. The first "Daily update" run on GitHub (2026-12-26, started with the button) passed every step in 2 min 58 s. Not seen yet: a run started by the schedule, a failing run, and the keepalive commit. 88 pytest and 132 Vitest tests pass.

**Done:** Phase 7 (Line Checker, committed and pushed) = a fifth player-page tab, "Line Checker" (`?tab=line`). New `lib/odds.ts`, `lib/projection.ts`, `lib/teams.ts`, `lib/backtest.ts`, `lib/lineChecker.ts` (all with tests), `components/LineChecker.tsx`, `scripts/model.ts` (`npm run model`: writes `teams.json` + `backtest.json`, ~15 s) and `pipeline/analysis/dispersion.py`. Method and numbers are in CLAUDE.md → "Projection method". Dispersion check: kills, assists and CS are clearly more spread out than Poisson, deaths only a little; the negative binomial won for all four, so it's used for all four. The backtest over 86,537 maps from 2026 beats the naive "last 10 hit rate" for every stat and mode, and predicted 50-60% Over hit 57.0%. The line and both odds are remembered per stat and per number of maps counted, and a line more than 2× or under half the expected value (and 2+ away) shows a "different count?" warning. 119 Vitest and 32 pytest tests pass. Phase 6 (tournament view, committed and pushed) = pipeline `build_tournaments` in `build.py` (+ test), `lib/tournaments.ts` (+ test), `pages/TournamentsPage.tsx`, `pages/TournamentPage.tsx`, a "Tournaments" link in the top bar and a Tournament column in the player games table. 77 Vitest and 32 pytest tests pass. Note: Oracle's Elixir gives some late-2026 events the year 2027 (they list under 2027), and a Worlds "Playoffs" is a separate tournament from the Worlds group stage. Phase 5 (domestic vs international, committed and pushed as 7fb1f53) = new `lib/scope.ts` (+ test) and `components/ScopeSummary.tsx`. A "Games" row (All / Domestic / International) next to Show / Count by / Format filters the games before everything else, so the chart, table, cards, Champions, Head-to-head and Compare (both players) all follow it. The Overview tab starts with a Domestic vs International side-by-side (games, win rate, K/D/A, KDA; every map on record, not affected by the filters) and a warning under 10 international maps (or none). 70 Vitest tests pass. Phases 0, 1, 2, 2.5, 2.6, 3, 4, 4.5 and 4.6 (all committed and pushed). Phase 4.6 (player page tabs) = under the header, Show / Count by / Format and the stat cards (always visible) there are now four tabs: Overview (chart, line, games table), Champions, Head-to-head, Compare. The tab is in the URL (`#/player/faker?tab=h2h`, Overview has no `?tab`), each switch is a history step so Back works, and a tab is built the first time it opens and then only hidden, so the chart line, opponent and compare player survive switching. New `lib/tabs.ts` (+ test), no stats logic changed. 64 Vitest tests pass. Phase 4.5 (compare players, committed and pushed) = new `lib/compare.ts` (pairing bars, warnings, with tests), `components/CompareSection.tsx` (search, side-by-side cards and top champions) and `CompareChart.tsx` (grouped bars). `ChampionSection` now exports `TopChampionCards` and `StatCards` exports `seriesExtraCard`, both reused. 62 Vitest tests pass. Phase 4 (head-to-head, committed) = new `site/src/lib/h2h.ts` + `components/H2HSection.tsx` at the bottom of the player page: opponent dropdown, headline, both players' averages, chart with line, table of every meeting; follows Count by and Format. 56 Vitest tests pass. Phase 3 (champion stats, committed and pushed) = new `site/src/lib/stats.ts` (`championStats`, `sortChampions`, `topChampions`, with tests) and `components/ChampionSection.tsx`: three "Top champions" cards plus a table sortable by games, win rate, kills, assists or KDA with a "Min games" choice (1 / 3 / 5 / 10, default 3; it only filters the table, the top cards always use 3), placed between the chart and the game table. It is built from the same games as the game table, so Show / Count by / Format all apply. 45 Vitest tests pass. Phase 2.6 (series view) = the pipeline now groups games into series (new `pipeline/series.py`) and every game in the player JSON has a `series` object (id, map number, format, maps, wins, losses). The player page has a "Count by" row (Auto / Per map / Maps 1+2 / Maps 1-3 / Full series) and a format filter (All / Bo3 only / Bo5 only); in series modes each bar is one series and Last 5/10/20/All counts series. 32 Vitest tests and 31 pytest tests pass. Phase 2.6 is committed and pushed. Phase 2.5 (visual upgrade) = the player page now has Last 5 / 10 / 20 / All, stat cards (avg K/D/A, KDA, win rate), a bar chart with a stat dropdown and an over/under line (green/red bars, "Over in 7 of 10"), and a table that shows 20 rows at a time with "Show more". No new library: the chart is plain SVG. 18 Vitest tests pass. Phase 2 = the site now has a `HashRouter`, a Home page with a search box (filters `players/index.json` by name and team as you type) and a Player page (header, Last 5 / Last 10 toggle, game table, averages row, loading / not-found / small-sample / partial-data messages). 8 Vitest tests (`cd site && npm test`) and 13 pytest tests pass. Phases 2 and 2.5 are committed and pushed.

**Broken / known problems:**
- Google Drive still refuses the script download (re-tested 2026-12-19 into a temp folder: all 3 tries got "Too many users have viewed or downloaded this file recently"). The CSVs in `data/raw/` were downloaded by hand in a browser. The `download.py` item in Phase 1 stays unticked, but this no longer blocks anything: Leaguepedia and the private repo cover it (Phase 8). Don't retest more than once a day.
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

**Good to know for the Line Checker (Phase 7):**
- After `python pipeline/run.py`, run `cd site && npm run model`, or the tab says the team data / backtest isn't built (it still works without an opponent adjustment).
- `npm run model -- --tune` prints a settings comparison and the best-fitting r. Re-run it each season and update `SETTINGS` / `R_MAP` / `R_SERIES_PER_MAP` in `projection.ts` plus the table in CLAUDE.md if they move.
- A player's role in `teams.json` comes from their player file (latest role), so the rare role swap is counted under the newer role.

**Next session: do exactly this**
1. **Do the fail-on-purpose test** (proves the open Phase 8 items "stops without deploying" and "GitHub emails you"):
   - In `daily.yml`, add a temporary input (a checkbox, off by default) to the manual "Run workflow" button, and a step that fails when it's ticked. Put the step **right after the tests, before "Load the history"**, so load, save, upload and deploy never happen. Scheduled runs must not be affected
   - Show the change to the owner, then commit and push. The owner starts the run with the box ticked
   - Check: the later steps and "Put it online" were skipped, `lol-stats-data` got no commit, the live site still works with the same "Last updated", a "Daily update failed" issue was opened and assigned to the owner, and the owner got an email (ask them)
   - Optional: run it a second time to see a comment on the same issue instead of a new one
   - Then **remove the input and the step**, commit and push, close the issue, and tick the items it proved
2. Check in the **Actions** tab that a run started by the schedule (09:17 UTC, "Scheduled") was green too. The one on 2026-12-26 won't ask Leaguepedia (the last request was under 20 hours before), so new games can only come from the 2026-12-27 run on
3. Then Phase 9, one item at a time. The keepalive item stays open until its first empty commit (after 45 quiet days)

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

## Phase 7 — Line Checker (projection tool, feature 6)
Was planned as a separate Projection page; built as a player-page tab instead, and it took in three Phase 10 items (champion adjustment, series totals, backtest).
- [x] **Dispersion check** (`pipeline/analysis/dispersion.py`): variance ÷ mean and best-fitting r per stat and role, plus real series totals. Kills 1.98, deaths 1.24, assists 2.74, CS 8.4 (median variance ÷ mean) → negative binomial for all four. Numbers in CLAUDE.md → "Projection method"
- [x] `lib/odds.ts`: American / decimal odds, implied chance, margin removed (with tests)
- [x] `lib/projection.ts`: negative binomial / Poisson chances of over, under and exactly; series totals; expected value = 30% recent (weighted) + 70% season, × opponent factor, × champion factor (both pulled toward average); Lean only with a 4-point edge and 15+ maps (with tests)
- [x] `lib/teams.ts` + `scripts/model.ts` (`npm run model`): `teams.json` = what each team gives up per role over its last 20 maps, compared with its home league (an LPL team at Worlds is compared with LPL)
- [x] **Backtest** (`lib/backtest.ts`, run by `npm run model`): every 2026 map and Bo3 / Bo5 series predicted from earlier days only; calibration buckets, Brier vs the naive "last 10 hit rate", Poisson vs negative binomial log-loss. Used to pick the blend weight, pull-back strengths and r (`--tune`). Test checks that no future data leaks in
- [x] Line Checker tab: stat, line, Count by (Per map / Maps 1+2 / Maps 1-3 / Auto, with a Bo3 / Bo5 choice when Format is "All formats"), optional opponent team and champion, Over / Under odds. Shows expected value, P(Over), P(Under), P(exactly), implied and fair chances, margin, edge, verdict with reason, sample size, a "How we got this number" breakdown, the calibration table with an accuracy note, and the "Estimates from past stats, not guarantees. Not betting advice." note. Follows the Games and Format filters
- [x] Line and odds remembered per stat and per maps counted (a per-map line never carries over to a series total), plus a warning when the line is more than 2× or under half the expected value and at least 2 away
- [x] Edges: under 15 maps (No Edge, says why), whole-number line (push), Maps 1-3 on a Bo3 (warning), missing `teams.json` / `backtest.json` (message), team with no data for the role, partial games, narrow screens

## Phase 8 — Daily updates + free hosting
**Decisions (2026-12-21):**
- Data = the current CSVs as history + the Leaguepedia API for new games every day. Google Drive is tried once per run as a bonus; a refusal is not a failure. In a test, Leaguepedia matched the CSVs exactly on K/D/A, CS and champion wherever both share a game id. LPL has no shared id, so its games are paired by scoreboard, and its CS differs in about 10% of rows.
- The history lives in a second, **private** repo (`lol-stats-data`), because Oracle's Elixir gives no clear permission to redistribute its files. Not a public Release, and not the Actions cache (anyone who can open a pull request can read it).
- The Line Checker stays on the public site (owner's choice, knowing Riot's policy bans betting functionality), with the note "For informational and entertainment purposes only. Not betting advice. 18+." No sportsbook links, affiliate codes or ads anywhere, checked by a test.
- The footer credits Oracle's Elixir, Riot (its full required wording, word for word; see CLAUDE.md → Attribution) and Leaguepedia (CC BY-SA 3.0).
- The footer credits may be links (Oracle's Elixir, Leaguepedia, the CC BY-SA 3.0 licence). They are the **only** exception to "no outside links" (2026-12-25).
- No CSVs in the Actions cache (confirmed 2026-12-25).

- [x] **Step 1:** check that Leaguepedia (and Drive) can be reached from GitHub's computers. Result (2026-12-21, run on GitHub): Leaguepedia works (1,500 rows, no "slow down"); Google Drive refused ("Too many users have viewed or downloaded this file recently"), as expected. The temporary workflow and script are deleted
- [x] **Step 2:** name-matching table, Leaguepedia names → ours (2026-12-21)
  - **Result:** `pipeline/leaguepedia_map.json` is built by `python pipeline/analysis/match_leaguepedia.py` (60 questions, about 20 minutes, because Leaguepedia told it to slow down 20 times). 2,896 of 2,898 games paired by id and 119 of 120 by scoreboard. All 54 leagues match one to one, 4,346 Leaguepedia player names point to 3,893 of our players, and 73 teams have a different name. 47 pytest tests pass.
  - **Checked on 640 games it wasn't built from** (490 random ones with a shared id, 150 without: 144 LPL, 4 WLDs, 2 DCGI). All 640 paired. Leagues: 6,400 of 6,400 player rows right. Players: 6,373 right, 26 differ, 1 not in the table. The 26: 17 are rows where the CSV has no real id and the table gives the player's real one; 7 are people with two real ids (Taeyoon 6, Vox 1); 2 are one game where the sources disagree on who played which role. Teams: 4 of 1,280 team-games differ (short-lived Leaguepedia spellings: `BRION`, `BRION Challengers`, `MIBR.LOS`).
  - **Rule fixed after the first run:** a real `playerid` always beats a `name:` id. Before, 26 players pointed at the `name:` one because it was seen more often.
  - **Game ids:** 18,491 of our 20,038 games have a Riot id like `LOLTMNT02_499492`, and Leaguepedia has the same id (`RiotPlatformGameId`). The other 1,547 look like `13411-13411_game_1` and have no shared id: LPL 1,479, DCGI 32, WLDs 24, DCup 6, WLRQ 6. Only 34 of 4,095 players appear just in those games.
  - **LPL games** pair up by start time (under 1 minute apart in the sample) plus the exact scoreboard: all 10 players with the same side, role, champion and K/D/A. 36 of 36 games in a test week paired. Map numbers and game lengths agree; CS differs in about 10% of rows.
  - **Leagues:** 52 of Leaguepedia's league names each point to exactly one of our codes, with nearly equal game counts (LCK 1,057 in both). LPL (`Tencent LoL Pro League`) and WLRQ weren't in that check, because they have no Riot id. Year, split and playoffs agree in 396 of 399 tournaments; the 3 others are LFL 2026, where our split is blank and Leaguepedia says Invitational / Spring / Summer (so those would get a different tournament key).
  - **Players:** the shown name differs in about 3-8% of rows (ignoring capitals), so match on Leaguepedia's page name (`Link`, e.g. `0ri (Adam Matěj)`) through shared games, never by spelling. A small early test found exactly one id per `Link`; the full run showed that's not always true (see Notes for step 3). 554 of our players have no real `playerid` (id `name:<name>`).
  - **Teams:** names differ in about 2-5% of rows with a shared id and 8% in LPL (e.g. `Team Gromp` / `Team Gromp (Australian Team)`). The table lists only the ones that differ.
  - **Seen on the way:** 24 `WLDs` games are really the LPL Regional Finals (September 2025 and 2026, LPL teams only). Both sources file them under Worlds, so the site counts them as international. Not changed; decide later.
  - **Notes for step 3:**
    - Oracle's Elixir gives 12 Leaguepedia players **two real ids** (e.g. Taeyoon: 140 games in 2025 under one, 125 in 2026 under the other; also Kratos, Vox, advance), so the site shows them as two players. About 200 of our 4,095 ids are second ids like this, most of them `name:` ids. The table could be used to merge them; not done. Look at each two-real-id case first: `Charm` may be two different people.
    - Leaguepedia changes capitals (`SPOOKY` / `Spooky (Miroslav Gochev)`). Owner's decision: don't guess, so another spelling counts as unknown and is printed. Ignoring capitals would be ambiguous for 7 names anyway.
    - Players who rename after the table is made will look new too (idea: Leaguepedia's `PlayerRedirects` table, not tried).
    - In 29 of 28,980 player rows the two sources disagree on the champion for a role (in the cases looked at, two teammates swapped). Those rows are left out of the table on purpose; 5 of our players were never paired.
    - Not on Leaguepedia under our game id / start time: 2 games (CD, ROL) and the Demacia Cup game `13023-13023_game_1`.
    - Leaguepedia allows roughly 6 questions in a row before it says "slow down".
- [x] **Step 3:** new games from Leaguepedia (2026-12-21). `pipeline/new_games.py`, called from `run.py`
  - **What it does:** asks for games since 10 days before the last time it asked (first time: before the newest CSV game), at most once per 20 hours, and keeps the answer untranslated in `data/leaguepedia/`. Unknown league or team = game left out. Unknown player = kept with the id `lp:<Leaguepedia page name>`. All are printed. Once the table knows a name, the stored games pick it up on the next run.
  - **Check on hidden games:** 4 days (19-22 August 2026) were hidden from the CSVs and fetched back: 208 of 211 games returned, 2,080 player rows. The other 3 were the only games of one team, so hiding them made that team unknown. Player, team, league, tournament, map number, champion, result, K/D/A, game length and series all match. CS is 1 off in 39 LPL rows. With nothing hidden, 0 games are added twice.
  - **First real run:** 7 new games, all HLL (up to 2026-12-20). Unknown: 10 leagues (mostly streamer and small cups Oracle's Elixir doesn't cover; also `Prime League 1st Division`, which held PRM 2nd Division games) and the team `Valkiria's Vikings` (3 Circuito Tormenta games left out).
  - 60 pytest and 119 Vitest tests pass.
  - **To add an unknown name:** add a line to `leaguepedia_map.json` under leagues, teams or players. Re-running `match_leaguepedia.py` rewrites that file, so lines added by hand are lost unless the CSVs have the name by then.
- [x] **Step 4:** history in the private repo (2026-12-23)
  - [x] **1 January problem** (2026-12-22)
    - **The pipeline** no longer stops when there is no CSV for the new year, when Drive refuses it or when Drive can't be reached. Leaguepedia supplies those games. Last year's CSV is still a must.
    - **2025 stays on the site** until 2027 has 5,000 games (owner's decision; around the end of May at 2026's pace), then drops off by itself. Without this, 1,252 of 4,095 players and 184 of 355 tournaments would have vanished on 1 January. If 2025 is still needed but its CSV is missing, the pipeline stops.
    - **Line Checker:** the season average used to switch from the last 40 maps to only the new year's maps at the 10th map (in January 2026 Faker's expected CS went from 286 to 319 in one map). Now the previous year counts as 10 extra maps, which also scores better in the backtest for all four stats. The 15-map minimum and "Based on N maps" now count only the newest year and the one before it. Under 10 maps in the new year, a note says so.
    - **Accuracy table:** it only covered the newest year, so in January it would have been almost empty. Now it starts at the second year on the site (all of 2026 stays in during early 2027).
    - **Checked** by running the pipeline as if it were 1 January 2027 (no 2027 games) and 15 January 2027 (189 made-up games, copied from January 2026).
    - The best-fitting r moved a little (deaths per map 9.3 instead of 8.1, the others by under 10%). Not changed; Phase 10 has an item for it.
  - [x] History in the private repo `lol-stats-data` (2026-12-23)
    - [x] Private repo made and filled (2026-12-23): both CSVs gzipped (80 MB → 23 MB each; GitHub refuses files over 100 MB) + the Leaguepedia games. Downloaded again and compared: identical
    - [x] Deploy key made and added (read/write, tested; it can't write to `lol-stats`). Its private half is the secret `HISTORY_DEPLOY_KEY` in `lol-stats`
    - [x] `pipeline/history.py load` / `save` (16 tests). Trial on throwaway copies, starting with an empty `data/`: load → `run.py` (4,095 player files) → save. Without a new CSV, a save adds only the small Leaguepedia files
    - [x] Tested on GitHub's computers with the real secret (2026-12-23, 37 seconds, every step passed): load worked, save made no commit because nothing was new. The temporary workflow is deleted; it's in commit `f22aff5` (`.github/workflows/test-history.yml`) as a starting point for `daily.yml`
    - **For `daily.yml`:** put the two repos **side by side** (`path: lol-stats` and `path: lol-stats-data`), and run `save` only if `run.py` worked. No artifact or cache of `data/` or the history (this repo is public)
  - Google Drive as a bonus: moved to Phase 9 (owner's decision 2026-12-23)
- [x] **Plan for Drive blocking the script download** (closed 2026-12-25, owner's decision): solved by steps 3 and 4. Leaguepedia supplies the new games and the private repo keeps the CSVs, so a refusal from Drive no longer stops anything. No CSVs in the Actions cache
- [x] **Step 5:** footer on every page (2026-12-25): "Last updated: <date>" from `meta.json` (the day in UTC), plus the credits (Oracle's Elixir, Riot, Leaguepedia CC BY-SA 3.0; see Decisions above)
  - `components/Footer.tsx` + `lib/footer.ts` (date text and the three allowed links, with a test). If `meta.json` can't be loaded, only the date is missing; the credits always show
  - "Last updated" is when the pipeline last built the data, not the date of the newest game
- [x] **Step 6:** Vite `base` set to the repo name (`/lol-stats/`) so the site works on GitHub Pages (2026-12-25)
  - The local site uses the same path: http://localhost:5173/lol-stats/ (the old address forwards there), so a wrong path shows up on this Mac first
  - Checked by serving the production build from a `/lol-stats/` folder, as Pages will: home, player, Line Checker, tournaments, tournament and "Player not found" all work, and nothing is asked for outside the folder. The real address was checked after the first run (2026-12-26)
- [x] **Step 7:** the Line Checker note ("For informational and entertainment purposes only. Not betting advice. 18+.") and a test that the site has no outside links (no sportsbook links, affiliate codes or ads). The only ones allowed are the three in `CREDIT_LINKS` (`site/src/lib/footer.ts`) (2026-12-25)
  - The note keeps its old first sentence ("Estimates from past stats, not guarantees.") and shows at the top and bottom of the tab
  - `site/scripts/links.test.ts` (runs with `npm test`) reads `src/`, `public/` (not the data) and `index.html`. It fails on any other web address and on any link worked out in code. Checked by planting a fake sportsbook link: the test failed and named the file
  - The three allowed addresses are written out in the test too, so allowing a new link means changing both files
- [x] **Step 8:** `.github/workflows/daily.yml` (2026-12-25): every day at 09:17 UTC + manual "Run workflow" button → tests → load history → pipeline → `npm run model` → build → save history → deploy to Pages. No cache or artifact of the CSVs. How it works: CLAUDE.md → "Daily workflow"
  - Rehearsed on this Mac: the main job's commands ran in order on fresh copies, with a throwaway copy of the history. The keepalive and failure-report steps were tried on made-up situations
  - First run on GitHub (2026-12-26, started with the button): green in 2 min 58 s. The deploy key could read and write (`lol-stats-data` got the commit `7c53c0b`), Pages deployed, and the only upload was the built site (16 MB zipped, deleted after a day). No caches
- [ ] Workflow stops without deploying if the pipeline or tests fail, so the last good site stays up (built in; the first run was green, so not seen yet)
- [x] Turn on GitHub Pages (Source: GitHub Actions) and check the live URL (2026-12-26): search, player page with all five tabs, Line Checker, tournaments, a tournament and "Player not found" work. 4,095 players and 355 tournaments, the same as on this Mac. The raw CSVs and Leaguepedia files can't be reached there
- [ ] Keepalive: GitHub turns off scheduled workflows after 60 days with no repo activity. Add a keepalive step and note it in the README (both written 2026-12-25). In the first run the step correctly did nothing. Still to see: the empty commit itself, after 45 quiet days, and that GitHub counts it as activity
- [ ] Make sure GitHub emails you when a scheduled run fails (a failure also opens a "Daily update failed" issue assigned to the owner)

## Phase 9 — Polish
- [ ] Merge players whom Oracle's Elixir gives two ids (Taeyoon, Kratos, Vox, advance...), using `leaguepedia_map.json`. Look at each two-real-id case first (`Charm` may be two people). Owner's decision 2026-12-21: not before Phase 9
- [ ] Make the player page's series-view explanation (the paragraph under Show / Count by / Format) collapsible, e.g. a short "What is series view?" toggle, so the top block is shorter in narrow windows
- [ ] Works well on a phone (tables scroll, tap targets big enough)
- [ ] Replace the chart's bar tooltips (plain SVG `<title>`, which is slow to appear and doesn't work on a phone) with a custom tooltip that shows right away on hover and opens on tap
- [ ] Champion icons (optional, only from a free source that's OK to use)
- [ ] Basic page titles and a favicon
- [ ] Check the site size stays (Phase 1 output is ~83 MB of JSON in 4,095 player files, ~20 KB each; most of it is the opponent info repeated in every game. Fine for Pages, but re-check)
- [ ] Google Drive as a bonus: the new year's CSV is already tried once per run; refreshing a year we already have isn't built. Owner's decision 2026-12-23: refresh an existing CSV **at most once a month**, to keep `lol-stats-data` small (each refresh adds about 24 MB for good, so ~290 MB a year)

## Phase 10 — Projection v2
- [x] ~~Optional champion adjustment~~ (done in Phase 7)
- [x] ~~Series totals~~ (done in Phase 7)
- [x] ~~Backtest and calibration table~~ (done in Phase 7)
- [ ] Re-check the dispersion choice and the tuned settings with the latest season's data (`dispersion.py`, `npm run model -- --tune`)
- [ ] **Expected winner**: adjust kills and deaths for which team is expected to win (winners get more kills and fewer deaths), e.g. from the two teams' recent map win rates
- [ ] **Expected game length**: adjust for how long the game is likely to be (longer games mean more kills, assists and CS), e.g. from both teams' average game length
- [ ] Maybe: a separate r for support kills (~2.3 instead of 3.0), and a per-game `position` in the player JSON so role swaps are counted correctly in `teams.json`

## Later ideas (not committed)
- [ ] Leaguepedia for proper tournament names and as a backup data source
- [ ] Older seasons (load more years, maybe as separate archive files)
- [ ] Team pages
- [ ] Patch filter
