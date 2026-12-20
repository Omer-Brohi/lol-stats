// Champion stats: group a list of games by champion and work out the usual numbers for each.
import { averages, type Averages } from './recent'
import type { Game } from './types'

export type ChampionRow = Averages & { champion: string }

export type ChampionSort = 'games' | 'winRate' | 'kills' | 'assists' | 'kda'
export const CHAMPION_SORTS: { key: ChampionSort; label: string }[] = [
  { key: 'games', label: 'Games' },
  { key: 'winRate', label: 'Win rate' },
  { key: 'kills', label: 'Kills' },
  { key: 'assists', label: 'Assists' },
  { key: 'kda', label: 'KDA' },
]

/** One row per champion. Games with no champion name are skipped. Order: most games first, then A-Z. */
export function championStats(games: Game[]): ChampionRow[] {
  const byChampion = new Map<string, Game[]>()
  for (const g of games) {
    const name = g.champion?.trim()
    if (!name) continue
    byChampion.set(name, [...(byChampion.get(name) ?? []), g])
  }
  return [...byChampion].map(([champion, list]) => ({ champion, ...averages(list) }))
    .sort((a, b) => b.games - a.games || a.champion.localeCompare(b.champion))
}

/** Sorts a copy, biggest first. Rows with no value for the column (null) always go last; ties go to more games, then A-Z. */
export function sortChampions(rows: ChampionRow[], by: ChampionSort): ChampionRow[] {
  return [...rows].sort((a, b) => {
    const x = a[by], y = b[by]
    if (x === null && y !== null) return 1
    if (y === null && x !== null) return -1
    if (x !== null && y !== null && x !== y) return y - x // Infinity (a "Perfect" KDA) sorts first too
    return b.games - a.games || a.champion.localeCompare(b.champion)
  })
}

export type TopChampions = {
  mostPlayed: ChampionRow | null
  bestWinRate: ChampionRow | null // among champions with at least `minGames`; null if none qualify
  bestKda: ChampionRow | null
  minGames: number
}

/** Picks the headline champions. "Best" picks need `minGames` so one lucky game doesn't win. */
export function topChampions(rows: ChampionRow[], minGames = 3): TopChampions {
  const best = (key: 'winRate' | 'kda') =>
    sortChampions(rows.filter((r) => r.games >= minGames && r[key] !== null), key)[0] ?? null
  return { mostPlayed: rows[0] ?? null, bestWinRate: best('winRate'), bestKda: best('kda'), minGames }
}

export const MIN_GAMES_OPTIONS = [1, 3, 5, 10]

/** Keeps champions with at least `min` games. */
export const filterMinGames = (rows: ChampionRow[], min: number): ChampionRow[] => rows.filter((r) => r.games >= min)
