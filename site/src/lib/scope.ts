import type { Game } from './types'
import { averages, type Averages } from './recent'

/** The Domestic / International / All filter on the player page. */
export type Scope = 'all' | 'domestic' | 'international'

export const SCOPES: { key: Scope; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'domestic', label: 'Domestic' },
  { key: 'international', label: 'International' },
]

/** Under this many international maps the numbers are a small sample. */
export const LOW_INTERNATIONAL = 10

/** Keep only the games in the chosen scope (a series sits in one league, so series are never split). */
export function filterScope(games: Game[], scope: Scope): Game[] {
  if (scope === 'all') return games
  return games.filter((g) => g.isInternational === (scope === 'international'))
}

export type ScopeSummary = { domestic: Averages; international: Averages }

/** Averages for the domestic maps and the international maps, side by side. */
export function scopeSummary(games: Game[]): ScopeSummary {
  return {
    domestic: averages(filterScope(games, 'domestic')),
    international: averages(filterScope(games, 'international')),
  }
}

/** Warning text when the international sample is missing or small; null when it is big enough. */
export function internationalWarning(count: number): string | null {
  if (count === 0) return 'No international games on record for this player.'
  if (count < LOW_INTERNATIONAL) {
    return `Only ${count} international ${count === 1 ? 'map' : 'maps'} on record, so the international numbers are a small sample.`
  }
  return null
}
