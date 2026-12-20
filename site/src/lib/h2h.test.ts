import { describe, expect, it } from 'vitest'
import { gamesVersus, h2hSummary, listOpponents, opponentKey, opponentSide } from './h2h'
import type { Game } from './types'

type Opts = { opp?: string | null; oppId?: string | null; result?: 1 | 0 | null; k?: number; d?: number; a?: number; ok?: number; od?: number; oa?: number
  series?: { id: string; map: number; format: 'Bo3' | 'Bo5' | null; maps: number; wins: number; losses: number } | null; date?: string; team?: string }

const game = (id: string, o: Opts = {}): Game => {
  const opp = o.opp === undefined ? 'Chovy' : o.opp
  return {
    gameId: id, date: o.date ?? '2026-01-01 00:00:00', league: 'LCK', tournamentKey: 'x', isInternational: false,
    side: 'Blue', result: o.result === undefined ? 1 : o.result, champion: 'Azir', kills: o.k ?? 4, deaths: o.d ?? 1, assists: o.a ?? 6, cs: 300,
    gameLength: 1800, opponentTeam: o.team ?? 'GEN', series: o.series ?? null,
    opponent: opp === null ? null : { id: o.oppId === undefined ? `id-${opp}` : o.oppId, name: opp, champion: 'Ahri', kills: o.ok ?? 2, deaths: o.od ?? 3, assists: o.oa ?? 4, cs: 280 },
  }
}
const ser = (id: string, map: number, wins: number, losses: number, format: 'Bo3' | 'Bo5' = 'Bo3') => ({ id, map, format, maps: wins + losses, wins, losses })

describe('listOpponents', () => {
  const games = [
    game('1', { result: 1, team: 'GEN' }), game('2', { result: 0, team: 'GEN' }), game('3', { opp: 'Zeka', result: 1, team: 'HLE' }),
    game('4', { opp: null }), game('5', { opp: 'Chovy', result: 1 }),
  ]
  it('counts meetings and records, most meetings first, skipping games with no opponent', () => {
    const rows = listOpponents(games)
    expect(rows.map((r) => [r.name, r.games, r.wins, r.losses])).toEqual([['Chovy', 3, 2, 1], ['Zeka', 1, 1, 0]])
    expect(rows[1].team).toBe('HLE')
  })
  it('falls back to the name when the opponent has no id', () => {
    const g = game('6', { opp: 'Nobody', oppId: null })
    expect(opponentKey(g)).toBe('name:Nobody')
    expect(opponentKey(game('7', { opp: null }))).toBeNull()
  })
})

describe('gamesVersus / opponentSide', () => {
  const games = [game('1'), game('2', { opp: 'Zeka' }), game('3', { result: 0 })]
  it('keeps only games against that opponent', () => {
    expect(gamesVersus(games, 'id-Chovy').map((g) => g.gameId)).toEqual(['1', '3'])
  })
  it("swaps in the opponent's numbers and flips the result", () => {
    const side = opponentSide([game('1', { result: 1, ok: 7, od: 0, oa: 9 }), game('2', { result: null })])
    expect([side[0].kills, side[0].deaths, side[0].assists, side[0].champion, side[0].result]).toEqual([7, 0, 9, 'Ahri', 0])
    expect(side[1].result).toBeNull()
  })
})

describe('h2hSummary per map', () => {
  const games = [
    game('1', { result: 1, k: 4, d: 2, a: 6, ok: 2, od: 4, oa: 2 }),
    game('2', { result: 0, k: 2, d: 4, a: 2, ok: 6, od: 2, oa: 6 }),
    game('3', { result: 1, k: 6, d: 0, a: 4, ok: 1, od: 3, oa: 1 }),
    game('4', { opp: 'Zeka', result: 0 }),
  ]
  const s = h2hSummary(games, 'id-Chovy', 'map', 'all')
  it('counts wins and losses over the meetings', () => {
    expect([s.meetings, s.won, s.lost]).toEqual([3, 2, 1])
  })
  it("averages both players' K/D/A over the same games", () => {
    expect([s.player.kills, s.player.deaths, s.player.assists]).toEqual([4, 2, 4])
    expect([s.opponent.kills, s.opponent.deaths, s.opponent.assists]).toEqual([3, 3, 3])
    expect(s.opponent.wins).toBe(1) // the opponent won what we lost
  })
  it('leaves out other opponents and honours the format filter', () => {
    expect(s.maps).toHaveLength(3)
    expect(h2hSummary(games, 'id-Chovy', 'map', 'Bo5').meetings).toBe(0)
  })
  it('has nothing for an opponent never faced', () => {
    const none = h2hSummary(games, 'id-Nobody', 'map', 'all')
    expect([none.meetings, none.won, none.player.kills]).toEqual([0, 0, null])
  })
})

describe('h2hSummary by series', () => {
  // newest first: a Bo3 won 2-1 (3 maps), a Bo3 lost 0-2 (2 maps), a Bo5 won 3-0, and a Bo1 that series view skips
  const games = [
    game('a3', { result: 1, date: '2026-03-01 12:00:00', series: ser('a', 3, 2, 1) }),
    game('a2', { result: 0, date: '2026-03-01 11:00:00', series: ser('a', 2, 2, 1) }),
    game('a1', { result: 1, date: '2026-03-01 10:00:00', series: ser('a', 1, 2, 1) }),
    game('b2', { result: 0, date: '2026-02-01 11:00:00', series: ser('b', 2, 0, 2) }),
    game('b1', { result: 0, date: '2026-02-01 10:00:00', series: ser('b', 1, 0, 2) }),
    game('c3', { result: 1, date: '2026-01-02 12:00:00', series: ser('c', 3, 3, 0, 'Bo5') }),
    game('c2', { result: 1, date: '2026-01-02 11:00:00', series: ser('c', 2, 3, 0, 'Bo5') }),
    game('c1', { result: 1, date: '2026-01-02 10:00:00', series: ser('c', 1, 3, 0, 'Bo5') }),
    game('d1', { result: 1, date: '2025-12-01 10:00:00', series: ser('d', 1, 1, 0, 'Bo3') }),
  ]
  it('counts one meeting per series, won by the map score', () => {
    const s = h2hSummary(games, 'id-Chovy', 'full', 'all')
    expect([s.meetings, s.won, s.lost]).toEqual([4, 3, 1])
    expect(s.maps).toHaveLength(9) // every map of every series, for the table and averages
  })
  it('honours the format filter', () => {
    const s = h2hSummary(games, 'id-Chovy', 'auto', 'Bo5')
    expect([s.meetings, s.won, s.lost]).toEqual([1, 1, 0])
  })
  it('ignores games with no series (Bo1 / unclear) in series modes', () => {
    const s = h2hSummary([...games, game('z', { series: null })], 'id-Chovy', 'maps12', 'all')
    expect(s.meetings).toBe(4)
  })
})
