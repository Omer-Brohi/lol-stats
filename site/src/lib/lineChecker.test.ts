import { describe, expect, it } from 'vitest'
import { backtestMode, championCounts, checkLine, checkOdds, countedMaps, filterFormat, lineKey, lineWarning } from './lineChecker'
import { R_SERIES_PER_MAP } from './projection'
import type { Game } from './types'

const games = (n: number, format: 'Bo3' | 'Bo5' = 'Bo3'): Game[] =>
  Array.from({ length: n }, (_, i) => ({
    gameId: `g${i}`, date: '2026-05-01 10:00:00', champion: i < 3 ? 'Ahri' : 'Azir', kills: 4, deaths: 3, assists: 6, cs: 250,
    series: { id: `s${i}`, map: 1, format, maps: 2, wins: 2, losses: 0 },
  }) as Game)

describe('counting maps', () => {
  it('Auto follows the match format', () => {
    expect(countedMaps('auto', 'Bo3')).toBe(2)
    expect(countedMaps('auto', 'Bo5')).toBe(3)
    expect(countedMaps('map', 'Bo5')).toBe(1)
    expect(countedMaps('maps13', 'Bo3')).toBe(3)
    expect(backtestMode(3)).toBe('maps13')
  })
  it('the Format filter keeps only maps of that format', () => {
    expect(filterFormat([...games(2, 'Bo3'), ...games(3, 'Bo5')], 'Bo5')).toHaveLength(3)
    expect(filterFormat(games(2), 'all')).toHaveLength(2)
  })
  it('champion counts, most played first', () => {
    expect(championCounts(games(5))).toEqual([{ champion: 'Ahri', maps: 3 }, { champion: 'Azir', maps: 2 }])
  })
})

describe('checkOdds', () => {
  it('works out implied and fair chances once both prices are valid', () => {
    const c = checkOdds('-120', '-110')
    expect(c.impliedOver).toBeCloseTo(0.5455, 4)
    expect(c.fair!.over + c.fair!.under).toBeCloseTo(1, 12)
    expect(checkOdds('-120', '').fair).toBeNull()
    expect(checkOdds('abc', '').overBad).toBe(true)
    expect(checkOdds('', '').overBad).toBe(false)
  })
})

describe('checkLine', () => {
  it('series totals add up the maps', () => {
    const c = checkLine(games(20), 'kills', 7.5, 2, null, null, null)
    expect(c.expected).toBeCloseTo(8, 10)
    expect(c.dist!.r).toBeCloseTo(2 * R_SERIES_PER_MAP.kills, 10)
    expect(c.probs!.over + c.probs!.under).toBeCloseTo(1, 10)
  })
  it('no line yet: expected value but no chances or verdict', () => {
    const c = checkLine(games(20), 'kills', null, 1, null, null, null)
    expect(c.expected).toBe(4)
    expect(c.probs).toBeNull()
    expect(c.judgement).toBeNull()
  })
  it('too few maps: never a Lean, whatever the odds', () => {
    const c = checkLine(games(5), 'kills', 0.5, 1, null, null, { over: 0.2, under: 0.8, margin: 0 })
    expect(c.judgement!.verdict).toBe('none')
  })
  it('maps from before the previous year do not count toward the minimum', () => {
    const from = (n: number, year: string) => games(n).map((g) => ({ ...g, date: `${year}-05-01 10:00:00` }))
    const c = checkLine([...from(2, '2027'), ...from(12, '2026'), ...from(50, '2025')], 'kills', 0.5, 1, null, null, { over: 0.2, under: 0.8, margin: 0 })
    expect(c.projection.season.used).toBe(14)
    expect(c.judgement!.verdict).toBe('none')
  })
  it('no games: nothing to project', () => {
    expect(checkLine([], 'kills', 4.5, 1, null, null, null).expected).toBeNull()
  })
})

describe('line memory and the far-line warning', () => {
  it('keys lines by stat and maps counted', () => {
    expect(lineKey('kills', 1)).not.toBe(lineKey('kills', 3))
    expect(lineKey('kills', 3)).not.toBe(lineKey('cs', 3))
    expect(lineKey('kills', countedMaps('auto', 'Bo5'))).toBe(lineKey('kills', countedMaps('maps13', 'Bo3')))
  })
  it('warns when the line is more than 2x or under half the expected value', () => {
    expect(lineWarning(3.5, 11.1, 'maps 1-3')).toContain('different count') // a per-map line on a series total
    expect(lineWarning(9.5, 3.7, 'per map')).toContain('different count')
    expect(lineWarning(4.5, 3.7, 'per map')).toBeNull()
    expect(lineWarning(250.5, 240, 'per map')).toBeNull()
  })
  it('stays quiet for small numbers that are only a little apart, and without an expected value', () => {
    expect(lineWarning(1.5, 0.7, 'per map')).toBeNull() // 2x, but only 0.8 away
    expect(lineWarning(0.5, 0, 'per map')).toBeNull()
    expect(lineWarning(4.5, null, 'per map')).toBeNull()
  })
})
