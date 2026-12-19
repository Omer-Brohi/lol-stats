import type { Game } from './types'

export type StatKey = 'kills' | 'deaths' | 'assists' | 'cs'
export const STATS: { key: StatKey; label: string }[] = [
  { key: 'kills', label: 'Kills' },
  { key: 'deaths', label: 'Deaths' },
  { key: 'assists', label: 'Assists' },
  { key: 'cs', label: 'CS' },
]

export type Range = 5 | 10 | 20 | 'all'
export const RANGES: Range[] = [5, 10, 20, 'all']
/** "All" would be unreadable as a chart, so the chart only ever shows this many games. */
export const CHART_MAX_GAMES = 30
/** The table adds this many rows at a time. */
export const TABLE_PAGE = 20

/** The player's selected games (input is newest first; 'all' keeps everything). */
export const selectGames = (games: Game[], range: Range): Game[] =>
  range === 'all' ? games : games.slice(0, range)

/** Games for the chart: the most recent CHART_MAX_GAMES, oldest first so time runs left to right. */
export const chartGames = (games: Game[]): Game[] => games.slice(0, CHART_MAX_GAMES).reverse()

/** Turns what the user typed ("4.5", "4,5", " 3 ") into a line, or null if it's blank or not a number. */
export function parseLine(text: string): number | null {
  const t = text.trim().replace(',', '.')
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}

export type Verdict = 'over' | 'under' | 'exact'
export const verdict = (value: number, line: number): Verdict =>
  value > line ? 'over' : value < line ? 'under' : 'exact'

export type HitRate = { over: number; under: number; exact: number; counted: number }

/** Counts games over / under / exactly on the line. Missing values (partial games) are skipped. */
export function hitRate(values: (number | null)[], line: number): HitRate {
  const result: HitRate = { over: 0, under: 0, exact: 0, counted: 0 }
  for (const v of values) {
    if (v === null) continue
    result[verdict(v, line)] += 1
    result.counted += 1
  }
  return result
}
