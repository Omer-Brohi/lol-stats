import { describe, expect, it } from 'vitest'
import { dateRange, filterTournaments, groupTournaments, leaderboard, playerRow, sortLeaderboard } from './tournaments'
import type { GameSeries, TournamentGame, TournamentPlayer, TournamentSummary } from './types'

const t = (key: string, league: string, year: number, endDate: string, isInternational = false): TournamentSummary => ({
  key, name: key, league, year, split: '', playoffs: false, isInternational, startDate: '2026-01-01', endDate, games: 10, teams: 4,
})

const list = [
  t('lck-2026-spring', 'LCK', 2026, '2026-04-01'),
  t('lck-2026-summer', 'LCK', 2026, '2026-08-01'),
  t('lpl-2026', 'LPL', 2026, '2026-07-01'),
  t('msi-2026', 'MSI', 2026, '2026-06-01', true),
  t('lck-2025', 'LCK', 2025, '2025-09-01'),
]

describe('tournament list', () => {
  it('filters by type, year and league', () => {
    expect(filterTournaments(list, { type: 'international', year: 'all', league: 'all' }).map((x) => x.key)).toEqual(['msi-2026'])
    expect(filterTournaments(list, { type: 'domestic', year: 2026, league: 'LCK' }).map((x) => x.key)).toEqual(['lck-2026-spring', 'lck-2026-summer'])
    expect(filterTournaments(list, { type: 'all', year: 'all', league: 'all' })).toHaveLength(5)
  })

  it('groups newest year first, international leagues first, newest tournament first', () => {
    const groups = groupTournaments(list)
    expect(groups.map((g) => g.year)).toEqual([2026, 2025])
    expect(groups[0].groups.map((g) => g.league)).toEqual(['MSI', 'LCK', 'LPL'])
    expect(groups[0].groups[1].items.map((x) => x.key)).toEqual(['lck-2026-summer', 'lck-2026-spring'])
  })

  it('formats a date range', () => {
    expect(dateRange({ startDate: '2026-01-01', endDate: '2026-01-01' })).toBe('2026-01-01')
    expect(dateRange({ startDate: '2026-01-01', endDate: '2026-02-01' })).toBe('2026-01-01 – 2026-02-01')
  })
})

// A Bo3 won 2-1 by the player's team; the player's kills per map are given
const bo3 = (id: string, kills: number[], deaths: number[], wins: number, losses: number, date: string): TournamentGame[] =>
  kills.map((k, i) => {
    const series: GameSeries = { id, map: i + 1, format: 'Bo3', maps: kills.length, wins, losses }
    return { gameId: `${id}-${i + 1}`, date, result: i === 1 && wins === 2 && losses === 1 ? 0 : 1, champion: 'Ahri', kills: k, deaths: deaths[i], assists: 2, cs: 300, opponentTeam: 'X', series }
  })

const player = (name: string, position: string, games: TournamentGame[]): TournamentPlayer =>
  ({ id: name, file: name, name, team: 'T1', position, games })

describe('leaderboard', () => {
  const faker = player('Faker', 'mid', [...bo3('S2', [1, 1], [2, 2], 2, 0, '2026-02-01'), ...bo3('S1', [4, 2, 3], [1, 1, 1], 2, 1, '2026-01-01')])
  const zeus = player('Zeus', 'top', bo3('S3', [0, 0], [1, 1], 2, 0, '2026-02-01'))

  it('per map: plain averages', () => {
    const row = playerRow(faker, 'map')
    expect(row.games).toBe(5)
    expect(row.kills).toBeCloseTo(11 / 5)
    expect(row.deaths).toBeCloseTo(7 / 5)
    expect(row.cs).toBe(300)
  })

  it('maps 1+2: each series counts once, stat added up over its first two maps', () => {
    const row = playerRow(faker, 'maps12')
    expect(row.games).toBe(2)
    expect(row.kills).toBeCloseTo((2 + 6) / 2) // S2: 1+1, S1: 4+2
    expect(row.deaths).toBeCloseTo((4 + 2) / 2)
    expect(row.winRate).toBe(1) // won both series
    expect(row.kda).toBeCloseTo((4 + 4) / 3) // (avg kills 4 + avg assists 4) / avg deaths 3
  })

  it('role and minimum games filters', () => {
    expect(leaderboard([faker, zeus], 'map', 'mid', 1).map((r) => r.player.name)).toEqual(['Faker'])
    expect(leaderboard([faker, zeus], 'map', 'all', 3).map((r) => r.player.name)).toEqual(['Faker'])
    expect(leaderboard([faker, zeus], 'maps13', 'all', 1).map((r) => r.player.name)).toEqual(['Faker']) // Zeus' Bo3 had only 2 maps: no map 3
  })

  it('sorts, biggest first, and can flip', () => {
    const rows = leaderboard([faker, zeus], 'map', 'all', 1)
    expect(sortLeaderboard(rows, 'kills').map((r) => r.player.name)).toEqual(['Faker', 'Zeus'])
    expect(sortLeaderboard(rows, 'kills', 'asc').map((r) => r.player.name)).toEqual(['Zeus', 'Faker'])
    expect(sortLeaderboard(rows, 'kda')[0].player.name).toBe('Faker')
  })
})
