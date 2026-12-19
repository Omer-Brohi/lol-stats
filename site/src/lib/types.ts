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
}

export type PlayerFile = {
  id: string
  name: string
  team: string
  position: string
  games: Game[] // newest first
}

export type Meta = { updatedAt: string; years: number[]; sourceFiles: string[]; rowCount: number }
