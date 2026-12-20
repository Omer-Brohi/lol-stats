import { describe, expect, it } from 'vitest'
import { championStats, filterMinGames, sortChampions, topChampions } from './stats'
import type { Game } from './types'

const game = (champion: string, k: number | null, d: number | null, a: number | null, result: 1 | 0 | null, cs: number | null = 300): Game => ({
  gameId: `${champion}${Math.random()}`, date: '2026-01-01 00:00:00', league: 'LCK', tournamentKey: 'x', isInternational: false,
  side: 'Blue', result, champion, kills: k, deaths: d, assists: a, cs, gameLength: 1800, opponentTeam: 'T', opponent: null, series: null,
})

const games = [
  game('Ahri', 4, 1, 6, 1), game('Ahri', 2, 3, 4, 0), game('Ahri', 6, 2, 8, 1),
  game('Azir', 1, 2, 3, 0), game('Azir', 3, 0, 5, 1),
  game('Syndra', 9, 1, 2, 1),
  game('', 1, 1, 1, 1), // no champion: skipped
]

describe('championStats', () => {
  const rows = championStats(games)
  it('groups by champion, most games first', () => {
    expect(rows.map((r) => [r.champion, r.games])).toEqual([['Ahri', 3], ['Azir', 2], ['Syndra', 1]])
  })
  it('works out win rate, averages and KDA', () => {
    const ahri = rows[0]
    expect(ahri.wins).toBe(2)
    expect(ahri.winRate).toBeCloseTo(2 / 3)
    expect(ahri.kills).toBeCloseTo(4)
    expect(ahri.assists).toBeCloseTo(6)
    expect(ahri.kda).toBeCloseTo((12 + 18) / 6)
  })
  it('shows a perfect KDA as Infinity and skips partial games in averages', () => {
    const rows2 = championStats([game('Zed', 5, 0, 5, 1), game('Zed', null, null, null, 0, null)])
    expect(rows2[0].kda).toBe(Infinity)
    expect(rows2[0].games).toBe(2)
    expect(rows2[0].gamesWithKda).toBe(1)
  })
  it('returns nothing for no games', () => expect(championStats([])).toEqual([]))
})

describe('sortChampions', () => {
  const rows = championStats(games)
  it('sorts biggest first and does not change the input', () => {
    const copy = [...rows]
    expect(sortChampions(rows, 'kills').map((r) => r.champion)).toEqual(['Syndra', 'Ahri', 'Azir'])
    expect(rows).toEqual(copy)
  })
  it('breaks ties by games, and puts missing values last', () => {
    expect(sortChampions(rows, 'winRate')[0].champion).toBe('Syndra') // 100%
    const withNull = championStats([game('A', null, null, null, null), game('B', 1, 1, 1, 1)])
    expect(sortChampions(withNull, 'winRate').map((r) => r.champion)).toEqual(['B', 'A'])
  })
})

describe('topChampions', () => {
  it('needs a minimum number of games for the "best" picks', () => {
    const top = topChampions(championStats(games), 2)
    expect(top.mostPlayed?.champion).toBe('Ahri')
    expect(top.bestWinRate?.champion).toBe('Ahri') // 67%; Syndra's 100% is one game, so it doesn't count
    expect(top.bestKda?.champion).toBe('Azir') // (4+8)/2 = 6 beats Ahri's 5
  })
  it('is empty-safe', () => {
    const top = topChampions([], 3)
    expect(top.mostPlayed).toBeNull()
    expect(top.bestKda).toBeNull()
  })
})

describe('filterMinGames', () => {
  it('hides champions with fewer games', () => {
    const rows = championStats(games) // Ahri 3, Azir 2, Syndra 1
    expect(filterMinGames(rows, 1)).toHaveLength(3)
    expect(filterMinGames(rows, 2).map((r) => r.champion)).toEqual(['Ahri', 'Azir'])
    expect(filterMinGames(rows, 10)).toEqual([])
  })
})
