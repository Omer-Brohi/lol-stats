// The Line Checker tab's calculation: filtered games + choices → expected value, chances, odds comparison, verdict.
import type { StatKey } from './chart'
import { impliedProb, parseOdds, removeMargin, type Fair } from './odds'
import { championFactor, judge, lineProbs, project, statDist, type Dist, type Judgement, type LineProbs, type OppFactor, type Projection } from './projection'
import type { FormatFilter } from './series'
import type { BacktestMode, Game } from './types'

export type LcCount = 'map' | 'maps12' | 'maps13' | 'auto'
export const LC_COUNTS: { key: LcCount; label: string }[] = [
  { key: 'map', label: 'Per map' },
  { key: 'maps12', label: 'Maps 1+2' },
  { key: 'maps13', label: 'Maps 1-3' },
  { key: 'auto', label: 'Auto' },
]
export type MatchFormat = 'Bo3' | 'Bo5'

/** How many maps are added up: Auto = maps 1+2 for a Bo3, maps 1-3 for a Bo5. */
export function countedMaps(count: LcCount, match: MatchFormat): number {
  if (count === 'auto') return match === 'Bo5' ? 3 : 2
  return count === 'map' ? 1 : count === 'maps12' ? 2 : 3
}

/** What the user typed for one stat and count: the line and both prices. */
export type LineEntry = { line: string; over: string; under: string }
export const EMPTY_ENTRY: LineEntry = { line: '', over: '', under: '' }

/** Lines and odds are remembered per stat and per number of maps counted (Auto on a Bo5 shares maps 1-3's line). */
export const lineKey = (stat: StatKey, maps: number): string => `${stat}|${maps}`

/**
 * A warning when the line is far from the expected value: more than 2× or under half of it, and at least 2 away
 * (so small numbers like 1.5 support kills against an expected 0.7 don't trigger it). Null when the line looks normal.
 */
export function lineWarning(line: number, expected: number | null, countText: string): string | null {
  if (expected === null || expected <= 0) return null
  const far = (line > 2 * expected || line < expected / 2) && Math.abs(line - expected) >= 2
  return far
    ? `This line (${line}) is far from the expected ${expected.toFixed(1)} ${countText}. It may be meant for a different count (per map vs a series total) or stat, so check Count by before trusting the edge.`
    : null
}

/** Which backtest table fits these choices. */
export const backtestMode = (maps: number): BacktestMode => (maps === 1 ? 'map' : maps === 2 ? 'maps12' : 'maps13')

/** The page's Format filter applied to maps (the Domestic / International filter is applied before). */
export const filterFormat = (games: Game[], format: FormatFilter): Game[] =>
  format === 'all' ? games : games.filter((g) => g.series?.format === format)

/** Champions in the games with how many maps each, most played first. */
export function championCounts(games: Game[]): { champion: string; maps: number }[] {
  const counts = new Map<string, number>()
  for (const g of games) if (g.champion) counts.set(g.champion, (counts.get(g.champion) ?? 0) + 1)
  return [...counts].map(([champion, maps]) => ({ champion, maps })).sort((a, b) => b.maps - a.maps || a.champion.localeCompare(b.champion))
}

export type OddsCheck = {
  overText: string
  underText: string
  impliedOver: number | null // margin included
  impliedUnder: number | null
  fair: Fair | null // null until both prices are valid
  overBad: boolean // typed something that isn't a price
  underBad: boolean
}

export function checkOdds(overText: string, underText: string): OddsCheck {
  const over = parseOdds(overText)
  const under = parseOdds(underText)
  const impliedOver = over ? impliedProb(over) : null
  const impliedUnder = under ? impliedProb(under) : null
  return {
    overText, underText, impliedOver, impliedUnder,
    fair: impliedOver !== null && impliedUnder !== null ? removeMargin(impliedOver, impliedUnder) : null,
    overBad: overText.trim() !== '' && !over,
    underBad: underText.trim() !== '' && !under,
  }
}

export type LineCheck = {
  projection: Projection
  maps: number // maps added up (1 per map)
  expected: number | null // expected total over those maps
  dist: Dist | null
  probs: LineProbs | null // null until a line is typed
  judgement: Judgement | null
}

/** Everything the Line Checker shows, from the player's filtered games (newest first). */
export function checkLine(
  games: Game[], stat: StatKey, line: number | null, maps: number, opp: OppFactor | null, champion: string | null, fair: Fair | null,
): LineCheck {
  const champ = champion ? championFactor(games, champion, stat) : null
  const projection = project(games, stat, opp, champ)
  if (projection.perMap === null) return { projection, maps, expected: null, dist: null, probs: null, judgement: null }
  const dist = statDist(projection.perMap, stat, maps)
  const probs = line === null ? null : lineProbs(dist, line)
  return { projection, maps, expected: dist.mean, dist, probs, judgement: probs ? judge(probs, fair, projection.season.used) : null }
}
