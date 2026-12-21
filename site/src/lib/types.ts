// Shapes of the JSON files the pipeline writes (see CLAUDE.md → "JSON output").
export type IndexPlayer = {
  id: string
  name: string
  team: string
  position: string
  league: string
  file: string // player file name without ".json"
}

export type Opponent = {
  id: string | null
  name: string | null
  champion: string | null
  kills: number | null
  deaths: number | null
  assists: number | null
  cs: number | null
}

/** Which series (Bo1 / Bo3 / Bo5 match) a map belongs to. Scores are from the player's team's point of view. */
export type GameSeries = {
  id: string
  map: number // 1, 2, 3... within the series
  format: 'Bo1' | 'Bo3' | 'Bo5' | null // null = couldn't tell (missing map or level score)
  maps: number // maps played in the whole series
  wins: number
  losses: number
}

export type Game = {
  gameId: string
  date: string // "YYYY-MM-DD HH:MM:SS"
  league: string
  tournamentKey: string
  isInternational: boolean
  side: string
  result: 1 | 0 | null // 1 = win, 0 = loss
  champion: string
  kills: number | null
  deaths: number | null
  assists: number | null
  cs: number | null
  gameLength: number | null
  opponentTeam: string | null
  opponent: Opponent | null
  series: GameSeries | null
}

export type PlayerFile = {
  id: string
  name: string
  team: string
  position: string
  games: Game[] // newest first
}

export type Meta = { updatedAt: string; years: number[]; sourceFiles: string[]; rowCount: number }

/** One line of tournaments/index.json. */
export type TournamentSummary = {
  key: string // URL-safe slug, e.g. "lck-2026-summer-playoffs"
  name: string // "LCK 2026 Summer Playoffs"
  league: string
  year: number
  split: string // "" when blank
  playoffs: boolean
  isInternational: boolean
  startDate: string // "YYYY-MM-DD"
  endDate: string
  games: number // maps played
  teams: number
}

export type TeamRecord = { name: string; mapWins: number; mapLosses: number; seriesWins: number; seriesLosses: number }

/** One map as the tournament file stores it (a slimmer Game). */
export type TournamentGame = Pick<Game, 'gameId' | 'date' | 'result' | 'champion' | 'kills' | 'deaths' | 'assists' | 'cs' | 'opponentTeam' | 'series'>

export type TournamentPlayer = {
  id: string
  file: string // player file name without ".json" (used in site URLs)
  name: string
  team: string
  position: string
  games: TournamentGame[] // newest first
}

export type TournamentFile = TournamentSummary & { teamRecords: TeamRecord[]; players: TournamentPlayer[] }

// ---- teams.json and backtest.json (written by `npm run model`, used by the Line Checker) ----

export type Role = 'top' | 'jng' | 'mid' | 'bot' | 'sup'

/** Averages per map; null when no map had the stat (partial data). */
export type StatAverages = { kills: number | null; deaths: number | null; assists: number | null; cs: number | null }

/** What a team gives up to one role per map (the stats of the player facing it), over its last `window` maps. */
export type RoleAllowed = StatAverages & { maps: number }

export type TeamEntry = {
  name: string
  league: string | null // home league: most-played non-international league in the window (null = only international maps)
  lastDate: string // "YYYY-MM-DD" of the team's latest map
  maps: number
  roles: Partial<Record<Role, RoleAllowed>>
}

export type TeamsFile = {
  updatedAt: string
  window: number // maps per team
  teams: TeamEntry[] // sorted by league, then name
  leagues: Record<string, Partial<Record<Role, StatAverages>>> // average per role in each league's domestic maps
  overall: Partial<Record<Role, StatAverages>> // all leagues combined (fallback)
}

export type BacktestMode = 'map' | 'maps12' | 'maps13'

export type CalibrationBucket = { from: number; to: number; n: number; avgPredicted: number; hitRate: number }

export type BacktestResult = {
  predictions: number // games (or series) predicted
  lines: number // line checks scored (several lines per prediction)
  brier: number // average squared miss of the model (lower is better)
  brierNaive: number // same for "hit rate over the last 10"
  logLossNB: number
  logLossPoisson: number
  buckets: CalibrationBucket[]
}

export type BacktestFile = {
  generatedAt: string
  from: string // first predicted date
  to: string
  settings: Record<string, number | boolean>
  stats: Record<string, Partial<Record<BacktestMode, BacktestResult>>>
}
