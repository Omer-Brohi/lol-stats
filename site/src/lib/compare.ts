// Compare two players: line their bars up side by side and describe what makes the comparison shaky.
import { chartWindow } from './chart'
import type { Bar } from './series'

/** One slot on the compare chart: the i-th most recent bar of each player (either can be missing). */
export type Pair = { a: Bar | null; b: Bar | null }

/** Pairs the two players' bars from the newest end (both lists are newest first), oldest pair first.
 *  If one player has fewer bars, their older slots stay empty, so "latest" lines up on the right. */
export function pairBars(a: Bar[], b: Bar[]): Pair[] {
  const wa = chartWindow(a) // oldest first, at most the chart limit
  const wb = chartWindow(b)
  const n = Math.max(wa.length, wb.length)
  return Array.from({ length: n }, (_, i) => ({
    a: wa[wa.length - n + i] ?? null,
    b: wb[wb.length - n + i] ?? null,
  }))
}

/** Can this player be compared with the one whose page we're on? */
export const isSamePlayer = (fileA: string, fileB: string): boolean => fileA === fileB

const ROLE_NAMES: Record<string, string> = { top: 'Top', jng: 'Jungle', mid: 'Mid', bot: 'Bot', sup: 'Support' }
const roleName = (position: string) => ROLE_NAMES[position] ?? position

/** A warning when the two players play different roles (their kills, assists and CS aren't like for like); null when the same. */
export function roleWarning(nameA: string, posA: string, nameB: string, posB: string): string | null {
  if (posA === posB) return null
  return `${nameA} plays ${roleName(posA)} and ${nameB} plays ${roleName(posB)}. Different roles have different usual numbers (a support gets far more assists and less CS than a carry), so read the comparison with that in mind.`
}

/** A warning when a player has fewer items than the range asked for; null when the range is full (or "all"). */
export function sampleWarning(name: string, have: number, wanted: number, unit: string): string | null {
  if (have >= wanted) return null
  return `${name} has only ${have} ${unit}${have === 1 ? '' : unit === 'series' ? '' : 's'} on record here (asked for ${wanted}), so their numbers are a smaller sample.`
}
