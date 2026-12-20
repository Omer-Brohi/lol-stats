import { describe, expect, it } from 'vitest'
import { isSamePlayer, pairBars, roleWarning, sampleWarning } from './compare'
import type { Bar } from './series'

// bars newest first: key "n0" is the newest
const bars = (prefix: string, n: number): Bar[] =>
  Array.from({ length: n }, (_, i) => ({ key: `${prefix}${i}`, date: '', value: i, status: 'ok', note: '', tip: '' }))

describe('pairBars', () => {
  it('pairs the same number of bars, oldest first', () => {
    const pairs = pairBars(bars('a', 3), bars('b', 3))
    expect(pairs.map((p) => [p.a?.key, p.b?.key])).toEqual([['a2', 'b2'], ['a1', 'b1'], ['a0', 'b0']])
  })
  it('lines the newest games up on the right when one player has fewer', () => {
    const pairs = pairBars(bars('a', 3), bars('b', 1))
    expect(pairs.map((p) => p.b?.key ?? null)).toEqual([null, null, 'b0'])
    expect(pairs.map((p) => p.a?.key)).toEqual(['a2', 'a1', 'a0'])
  })
  it('handles an empty player and respects the chart limit', () => {
    expect(pairBars([], [])).toEqual([])
    expect(pairBars(bars('a', 50), []).length).toBe(30)
    expect(pairBars([], bars('b', 2)).map((p) => p.a)).toEqual([null, null])
  })
})

describe('warnings', () => {
  it('detects the same player by file name', () => {
    expect(isSamePlayer('x', 'x')).toBe(true)
    expect(isSamePlayer('x', 'y')).toBe(false)
  })
  it('warns only for different roles', () => {
    expect(roleWarning('Faker', 'mid', 'Chovy', 'mid')).toBeNull()
    expect(roleWarning('Faker', 'mid', 'Keria', 'sup')).toContain('Mid')
  })
  it('warns only when a player has fewer games than asked', () => {
    expect(sampleWarning('Faker', 10, 10, 'map')).toBeNull()
    expect(sampleWarning('Faker', 4, 10, 'map')).toContain('only 4 maps')
    expect(sampleWarning('Faker', 1, 5, 'series')).toContain('only 1 series')
  })
})
