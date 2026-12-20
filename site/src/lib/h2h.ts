// Head-to-head: the player against one opposing player in the same role (top vs top, jungle vs jungle...).
import { averages, type Averages } from './recent'
import { selectUnits, unitGames, type CountBy, type FormatFilter, type Unit } from './series'
import type { Game } from './types'

/** Who the opponent was. The pipeline gives players an id; if it's missing, fall back to the name. */
export const opponentKey = (g: Game): string | null => {
  const o = g.opponent
  if (!o) return null
  return o.id ?? (o.name?.trim() ? `name:${o.name.trim()}` : null)
}

export type OpponentOption = { key: string; name: string; team: string | null; games: number; wins: number; losses: number }

/** Everyone the player has faced in lane, most meetings first (ties: A-Z). Team = the team of the latest meeting. */
export function listOpponents(games: Game[]): OpponentOption[] {
  const byKey = new Map<string, OpponentOption>()
  for (const g of games) { // newest first, so the first game seen has the latest name and team
    const key = opponentKey(g)
    if (!key) continue
    const row = byKey.get(key) ?? { key, name: g.opponent!.name?.trim() || '?', team: g.opponentTeam, games: 0, wins: 0, losses: 0 }
    row.games += 1
    if (g.result === 1) row.wins += 1
    if (g.result === 0) row.losses += 1
    byKey.set(key, row)
  }
  return [...byKey.values()].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
}

/** Only the games against this opponent. */
export const gamesVersus = (games: Game[], key: string): Game[] => games.filter((g) => opponentKey(g) === key)

/** The opponent's side of each game, shaped like a Game so `averages` works on it. Their win is our loss. */
export const opponentSide = (games: Game[]): Game[] =>
  games.map((g) => ({
    ...g,
    champion: g.opponent?.champion ?? '',
    kills: g.opponent?.kills ?? null,
    deaths: g.opponent?.deaths ?? null,
    assists: g.opponent?.assists ?? null,
    cs: g.opponent?.cs ?? null,
    result: g.result === null ? null : g.result === 1 ? 0 : 1,
  }))

/** One meeting = one map (Per map) or one series (series modes). */
export type Meeting = { key: string; date: string; won: boolean | null }

/** Did the player's team win this unit? A map by its result, a series by its map score. Null = no result or level. */
export function meetingWon(unit: Unit): boolean | null {
  if (unit.series) {
    const { wins, losses } = unit.series
    return wins === losses ? null : wins > losses
  }
  const r = unit.games[0].result
  return r === null ? null : r === 1
}

export type H2HSummary = {
  units: Unit[] // newest first; these are the bars of the chart
  maps: Game[] // every map of those units, newest first (table and averages)
  meetings: number
  won: number
  lost: number
  player: Averages
  opponent: Averages
}

/** Everything the head-to-head section shows for one opponent. Count by and Format work exactly like on the rest of the page;
 *  the "Show" range is not used, so you always see every meeting. */
export function h2hSummary(games: Game[], opponent: string, mode: CountBy, format: FormatFilter): H2HSummary {
  const units = selectUnits(gamesVersus(games, opponent), mode, format, 'all')
  const maps = unitGames(units)
  const results = units.map(meetingWon)
  return {
    units,
    maps,
    meetings: units.length,
    won: results.filter((r) => r === true).length,
    lost: results.filter((r) => r === false).length,
    player: averages(maps),
    opponent: averages(opponentSide(maps)),
  }
}
