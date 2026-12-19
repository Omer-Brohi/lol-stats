import type { Game, IndexPlayer } from './types'

/** Players whose name or team contains the text (names starting with it come first). */
export function searchPlayers(players: IndexPlayer[], query: string, limit = 25): IndexPlayer[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const starts: IndexPlayer[] = []
  const contains: IndexPlayer[] = []
  for (const p of players) {
    const name = p.name.trim().toLowerCase()
    if (name.startsWith(q)) starts.push(p)
    else if (name.includes(q) || p.team.toLowerCase().includes(q)) contains.push(p)
  }
  return [...starts, ...contains].slice(0, limit)
}

/** The player's last n games (the input is already newest first). */
export const lastGames = (games: Game[], n: number): Game[] => games.slice(0, n)

export type Averages = {
  games: number
  wins: number
  losses: number
  kills: number | null
  deaths: number | null
  assists: number | null
  cs: number | null
  kda: number | null // (kills + assists) / deaths, from totals
  /** Wins / (wins + losses); null when no game has a result. */
  winRate: number | null
  /** Games that had K/D/A recorded; lower than `games` when some are partial. */
  gamesWithKda: number
}

const mean = (values: (number | null)[]): number | null => {
  const real = values.filter((v): v is number => v !== null)
  return real.length ? real.reduce((a, b) => a + b, 0) / real.length : null
}

export function averages(games: Game[]): Averages {
  const withKda = games.filter((g) => g.kills !== null && g.deaths !== null && g.assists !== null)
  const sum = (key: 'kills' | 'deaths' | 'assists') => withKda.reduce((total, g) => total + (g[key] ?? 0), 0)
  const deaths = sum('deaths')
  const wins = games.filter((g) => g.result === 1).length
  const decided = wins + games.filter((g) => g.result === 0).length
  return {
    games: games.length,
    wins,
    losses: games.filter((g) => g.result === 0).length,
    kills: mean(withKda.map((g) => g.kills)),
    deaths: mean(withKda.map((g) => g.deaths)),
    assists: mean(withKda.map((g) => g.assists)),
    cs: mean(games.map((g) => g.cs)),
    // zero deaths: KDA is undefined, so show "Perfect" in the UI instead of dividing by zero
    kda: withKda.length === 0 ? null : deaths === 0 ? Infinity : (sum('kills') + sum('assists')) / deaths,
    gamesWithKda: withKda.length,
    winRate: decided === 0 ? null : wins / decided,
  }
}

/** KDA for display; zero deaths shows "Perfect". */
export const kdaText = (kda: number | null): string => (kda === null ? '–' : kda === Infinity ? 'Perfect' : kda.toFixed(2))
