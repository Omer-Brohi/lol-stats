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
