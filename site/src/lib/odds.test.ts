import { describe, expect, it } from 'vitest'
import { impliedProb, parseOdds, removeMargin } from './odds'

describe('parseOdds', () => {
  it('reads American odds', () => {
    expect(parseOdds('-120')?.decimal).toBeCloseTo(1.8333, 4)
    expect(parseOdds('+150')?.decimal).toBeCloseTo(2.5, 6)
    expect(parseOdds('150')).toEqual({ decimal: 2.5, kind: 'american' })
    expect(parseOdds('−110')?.decimal).toBeCloseTo(1.9091, 4) // typographic minus
    expect(parseOdds('+100')?.decimal).toBe(2)
  })
  it('reads decimal odds', () => {
    expect(parseOdds('1.83')).toEqual({ decimal: 1.83, kind: 'decimal' })
    expect(parseOdds(' 2,10 ')).toEqual({ decimal: 2.1, kind: 'decimal' })
    expect(parseOdds('3')).toEqual({ decimal: 3, kind: 'decimal' })
  })
  it('is null for blank or impossible input', () => {
    for (const bad of ['', 'abc', '-50', '+99', '1', '0.8', '1e3', '--120']) expect(parseOdds(bad)).toBeNull()
  })
})

describe('impliedProb and removeMargin', () => {
  it('-120 implies 54.5%', () => expect(impliedProb(parseOdds('-120')!)).toBeCloseTo(0.5455, 4))
  it('scales both sides to add up to 100%', () => {
    const fair = removeMargin(0.5455, 0.5)
    expect(fair.over + fair.under).toBeCloseTo(1, 10)
    expect(fair.over).toBeCloseTo(0.5218, 4) // 0.5455 / 1.0455
    expect(fair.margin).toBeCloseTo(0.0455, 4)
  })
  it('-110 / -110 is a fair 50 / 50 with a 4.8% margin', () => {
    const p = impliedProb(parseOdds('-110')!)
    const fair = removeMargin(p, p)
    expect(fair.over).toBeCloseTo(0.5, 10)
    expect(fair.margin).toBeCloseTo(0.0476, 4)
  })
})
