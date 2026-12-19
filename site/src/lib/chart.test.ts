import { describe, expect, it } from 'vitest'
import { CHART_MAX_GAMES, chartWindow, hitRate, parseLine, selectGames, verdict } from './chart'
import type { Game } from './types'

const games = (n: number): Game[] =>
  Array.from({ length: n }, (_, i) => ({ gameId: `g${i}` }) as Game) // g0 is the newest

describe('selectGames', () => {
  it('takes the newest n, or everything for "all"', () => {
    expect(selectGames(games(50), 20)).toHaveLength(20)
    expect(selectGames(games(50), 'all')).toHaveLength(50)
    expect(selectGames(games(3), 10)).toHaveLength(3)
  })
})

describe('chartWindow', () => {
  it('keeps only the most recent games, oldest first', () => {
    const shown = chartWindow(games(100))
    expect(shown).toHaveLength(CHART_MAX_GAMES)
    expect(shown[0].gameId).toBe('g29')
    expect(shown[shown.length - 1].gameId).toBe('g0')
  })
  it('reverses short lists too', () => expect(chartWindow(games(3)).map((g) => g.gameId)).toEqual(['g2', 'g1', 'g0']))
})

describe('parseLine', () => {
  it('reads normal numbers', () => {
    expect(parseLine('4.5')).toBe(4.5)
    expect(parseLine(' 3 ')).toBe(3)
    expect(parseLine('4,5')).toBe(4.5)
    expect(parseLine('.5')).toBe(0.5)
  })
  it('is null for blank or junk', () => {
    for (const bad of ['', '  ', 'abc', '-1', '4.5.2', '1e3']) expect(parseLine(bad)).toBeNull()
  })
})

describe('hitRate', () => {
  it('counts over, under and exactly-on-the-line, skipping nulls', () => {
    expect(hitRate([5, 4, 3, 4.5, null, 6], 4.5)).toEqual({ over: 2, under: 2, exact: 1, counted: 5 })
    expect(hitRate([4, 4, 5], 4)).toEqual({ over: 1, under: 0, exact: 2, counted: 3 })
  })
  it('handles an empty list', () => expect(hitRate([], 2.5).counted).toBe(0))
})

describe('verdict', () => {
  it('compares a value with the line', () => {
    expect(verdict(5, 4.5)).toBe('over')
    expect(verdict(4, 4.5)).toBe('under')
    expect(verdict(4, 4)).toBe('exact')
  })
})
