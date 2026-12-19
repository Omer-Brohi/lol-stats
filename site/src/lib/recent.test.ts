import { describe, expect, it } from 'vitest'
import { averages, lastGames, searchPlayers } from './recent'
import type { Game, IndexPlayer } from './types'

const game = (over: Partial<Game> = {}): Game => ({
  gameId: 'g', date: '2026-01-01 00:00:00', league: 'LCK', tournamentKey: 'k', isInternational: false,
  side: 'Blue', result: 1, champion: 'Ahri', kills: 2, deaths: 1, assists: 3, cs: 300,
  gameLength: 1800, opponentTeam: 'X', opponent: null, series: null, ...over,
})
const player = (name: string, team: string): IndexPlayer =>
  ({ id: name, name, team, position: 'mid', league: 'LCK', file: name })

describe('searchPlayers', () => {
  const list = [player('Faker', 'T1'), player('Fakerino', 'Other'), player('Chovy', 'Gen.G'), player(' Bob', 'Faker Esports')]
  it('is empty for blank text', () => expect(searchPlayers(list, '  ')).toEqual([]))
  it('matches names case-insensitively, names starting with the text first', () => {
    expect(searchPlayers(list, 'faker').map((p) => p.name)).toEqual(['Faker', 'Fakerino', ' Bob'])
  })
  it('matches team names', () => expect(searchPlayers(list, 'gen.g').map((p) => p.name)).toEqual(['Chovy']))
  it('respects the limit', () => expect(searchPlayers(list, 'f', 1)).toHaveLength(1))
})

describe('lastGames', () => {
  it('takes the first n, and all of them when fewer exist', () => {
    const games = [game(), game(), game()]
    expect(lastGames(games, 2)).toHaveLength(2)
    expect(lastGames(games, 10)).toHaveLength(3)
  })
})

describe('averages', () => {
  it('averages K/D/A/CS and counts wins and losses', () => {
    const a = averages([game({ kills: 4, deaths: 2, assists: 6, cs: 100, result: 1 }), game({ kills: 0, deaths: 2, assists: 2, cs: 200, result: 0 })])
    expect([a.kills, a.deaths, a.assists, a.cs]).toEqual([2, 2, 4, 150])
    expect([a.wins, a.losses]).toEqual([1, 1])
    expect(a.kda).toBe(3) // (4 + 8) / 4
  })
  it('skips partial games (null stats) instead of counting them as zero', () => {
    const a = averages([game({ kills: 4, deaths: 1, assists: 0, cs: null }), game({ kills: null, deaths: null, assists: null, cs: 80 })])
    expect(a.kills).toBe(4)
    expect(a.cs).toBe(80)
    expect(a.gamesWithKda).toBe(1)
    expect(a.games).toBe(2)
  })
  it('gives nulls for no games, and Infinity KDA with zero deaths', () => {
    expect(averages([]).kills).toBeNull()
    expect(averages([game({ deaths: 0 })]).kda).toBe(Infinity)
  })
})

describe('averages: win rate', () => {
  it('is wins out of decided games', () => {
    expect(averages([game({ result: 1 }), game({ result: 1 }), game({ result: 0 }), game({ result: null })]).winRate).toBeCloseTo(2 / 3)
  })
  it('is null with no results', () => expect(averages([]).winRate).toBeNull())
})
