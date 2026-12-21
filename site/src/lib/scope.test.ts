import { describe, expect, it } from 'vitest'
import { filterScope, internationalWarning, scopeSummary } from './scope'
import type { Game } from './types'

const game = (isInternational: boolean, kills: number, result: 1 | 0 = 1): Game => ({
  gameId: `g${Math.random()}`, date: '2026-01-01 00:00:00', league: isInternational ? 'WLDs' : 'LCK', tournamentKey: 'x',
  isInternational, side: 'Blue', result, champion: 'Ahri', kills, deaths: 1, assists: 1, cs: 300, gameLength: 1800,
  opponentTeam: null, opponent: null, series: null,
})

const games = [game(false, 2), game(true, 6, 0), game(false, 4), game(true, 8)]

describe('filterScope', () => {
  it('keeps everything for all', () => expect(filterScope(games, 'all')).toHaveLength(4))
  it('keeps only domestic', () => expect(filterScope(games, 'domestic').every((g) => !g.isInternational)).toBe(true))
  it('keeps only international', () => expect(filterScope(games, 'international')).toHaveLength(2))
})

describe('scopeSummary', () => {
  it('averages each side separately', () => {
    const s = scopeSummary(games)
    expect(s.domestic.games).toBe(2)
    expect(s.domestic.kills).toBe(3)
    expect(s.international.kills).toBe(7)
    expect(s.international.winRate).toBe(0.5)
  })
  it('handles no international games', () => {
    expect(scopeSummary([game(false, 1)]).international.games).toBe(0)
  })
})

describe('internationalWarning', () => {
  it('warns on none, warns on few, is quiet on enough', () => {
    expect(internationalWarning(0)).toMatch(/No international/)
    expect(internationalWarning(3)).toMatch(/small sample/)
    expect(internationalWarning(10)).toBeNull()
  })
})
