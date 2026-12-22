import { describe, expect, it } from 'vitest'
import {
  MIN_MAPS, R_MAP, R_SERIES_PER_MAP, SETTINGS, championFactor, judge, lineProbs, opponentFactor, pmf, project, seasonAverage,
  shrinkFactor, statDist, weightedRecent,
} from './projection'
import type { Game } from './types'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Maps newest first; `kills` gives each map's kills. */
const maps = (kills: number[], opts: { year?: string; champion?: string } = {}): Game[] =>
  kills.map((k, i) => ({
    gameId: `g${i}`, date: `${opts.year ?? '2026'}-06-${String(28 - (i % 28)).padStart(2, '0')} 10:00:00`,
    champion: opts.champion ?? 'Ahri', kills: k, deaths: 2, assists: 5, cs: null,
  }) as Game)

describe('distributions', () => {
  it('Poisson matches known values', () => {
    const p = pmf({ mean: 2, r: null }, 3)
    expect(p[0]).toBeCloseTo(Math.exp(-2), 12)
    expect(p[2]).toBeCloseTo(2 * Math.exp(-2), 12) // 2²/2! · e^-2
  })
  it('probabilities add up to 1', () => {
    for (const dist of [{ mean: 4.3, r: 3.2 }, { mean: 4.3, r: null }, { mean: 250, r: 24 }, { mean: 760, r: 56 }]) {
      expect(sum(pmf(dist, 3000))).toBeCloseTo(1, 8)
    }
  })
  it('a negative binomial with a huge r is almost a Poisson', () => {
    const nb = pmf({ mean: 3, r: 1e7 }, 10)
    const po = pmf({ mean: 3, r: null }, 10)
    nb.forEach((v, i) => expect(v).toBeCloseTo(po[i], 5))
  })
  it('the negative binomial has the right mean and variance', () => {
    const p = pmf({ mean: 5, r: 2 }, 400)
    const m = sum(p.map((v, k) => v * k))
    const v = sum(p.map((x, k) => x * (k - m) ** 2))
    expect(m).toBeCloseTo(5, 6)
    expect(v).toBeCloseTo(5 + 25 / 2, 4) // mean + mean² / r
  })
  it('over + under + exact = 1, and exact is 0 on a .5 line', () => {
    const half = lineProbs({ mean: 4.3, r: 3.2 }, 3.5)
    expect(half.exact).toBe(0)
    expect(half.over + half.under).toBeCloseTo(1, 12)
    const whole = lineProbs({ mean: 4.3, r: 3.2 }, 4)
    expect(whole.exact).toBeGreaterThan(0)
    expect(whole.over + whole.under + whole.exact).toBeCloseTo(1, 12)
  })
  it('Poisson line probabilities by hand', () => {
    const { under, over } = lineProbs({ mean: 2, r: null }, 1.5) // under = P(0) + P(1) = 3e^-2
    expect(under).toBeCloseTo(3 * Math.exp(-2), 12)
    expect(over).toBeCloseTo(1 - 3 * Math.exp(-2), 12)
  })
  it('handles a line of 0 and a mean of 0', () => {
    expect(lineProbs({ mean: 2, r: null }, 0).exact).toBeCloseTo(Math.exp(-2), 12)
    expect(lineProbs({ mean: 0, r: 3 }, 0.5)).toEqual({ under: 1, exact: 0, over: 0 })
  })
  it('series totals multiply the mean and the size by the number of maps', () => {
    expect(statDist(4, 'kills', 1)).toEqual({ mean: 4, r: R_MAP.kills })
    const two = statDist(4, 'kills', 2)
    expect(two.mean).toBe(8)
    expect(two.r).toBeCloseTo(2 * R_SERIES_PER_MAP.kills, 10)
    expect(statDist(4, 'kills', 2, true).r).toBeNull()
  })
})

describe('expected value', () => {
  it('weightedRecent: newest counts most, weight halves every halfLife', () => {
    expect(weightedRecent([10, 0], 10, 1)).toBeCloseTo(10 / 1.5, 12) // weights 1 and 0.5
    expect(weightedRecent([4, 4, 4], 10, 5)).toBe(4)
    expect(weightedRecent([], 10, 5)).toBeNull()
    expect(weightedRecent([1, 2, 3, 100], 3, 1000)).toBeCloseTo(2, 2) // only the newest 3
  })
  it('seasonAverage counts the previous year as 10 extra maps', () => {
    const games = [...maps(Array(30).fill(6)), ...maps(Array(20).fill(2), { year: '2025' })]
    const s = seasonAverage(games, 'kills')
    expect(s).toMatchObject({ year: '2026', maps: 30, yearAvg: 6, prevYear: '2025', prevMaps: 20, prevAvg: 2, prevWeight: 10, used: 50 })
    expect(s.avg).toBeCloseTo((30 * 6 + 10 * 2) / 40, 12)
  })
  it('seasonAverage in January: a few maps move it a little, and it never jumps', () => {
    const last = maps(Array(150).fill(4), { year: '2026' })
    const older = maps(Array(150).fill(9), { year: '2025' })
    const after = (n: number) => seasonAverage([...maps(Array(n).fill(8), { year: '2027' }), ...last, ...older], 'kills')
    expect(after(2).avg).toBeCloseTo((2 * 8 + 10 * 4) / 12, 12)
    expect(after(2).used).toBe(152) // 2025 is on the site, but not behind this number
    for (let n = 1; n < 40; n++) expect(after(n + 1).avg! - after(n).avg!).toBeLessThan(0.4)
    expect(after(200).avg).toBeGreaterThan(7.8) // later in the year it's nearly all this year
  })
  it('seasonAverage without an earlier year, with a short one, and without data', () => {
    expect(seasonAverage(maps([3, 5]), 'kills')).toMatchObject({ avg: 4, maps: 2, prevYear: null, prevWeight: 0, used: 2 })
    const short = seasonAverage([...maps([6, 6]), ...maps([2], { year: '2025' })], 'kills')
    expect(short.prevWeight).toBe(1) // one old map counts as one, not ten
    expect(short.avg).toBeCloseTo(14 / 3, 12)
    expect(seasonAverage(maps([3]), 'cs')).toMatchObject({ avg: null, maps: 0, used: 0 })
  })
  it('shrinkFactor pulls toward 1', () => {
    expect(shrinkFactor(0, 2, 10)).toBe(1)
    expect(shrinkFactor(10, 2, 10)).toBe(1.5)
    expect(shrinkFactor(1000, 2, 10)).toBeCloseTo(1.99, 2)
  })
  it('opponentFactor compares with the league and shrinks', () => {
    const f = opponentFactor('T1', { maps: 10, kills: 3, deaths: 3, assists: 6, cs: 250 }, 'LCK', { kills: 4, deaths: 3, assists: 6, cs: 250 }, 'kills', { ...SETTINGS, teamK: 10 })!
    expect(f.factor).toBeCloseTo((10 * 0.75 + 10) / 20, 12)
    expect(opponentFactor('X', undefined, 'LCK', undefined, 'kills')).toBeNull()
  })
  it('championFactor: the plan example (3 maps at 7, overall 4) gives 5.125', () => {
    const games = [...maps([7, 7, 7], { champion: 'Ahri' }), ...maps([3, 3, 3, 3, 3, 3, 3, 3, 3], { champion: 'Azir' })]
    const c = championFactor(games, 'Ahri', 'kills', { ...SETTINGS, champK: 5 })!
    expect(c.overall).toBe(4)
    expect(c.factor * c.overall).toBeCloseTo((3 * 7 + 5 * 4) / 8, 12)
    expect(championFactor(games, 'Zed', 'kills')!.factor).toBe(1) // never played: no change
  })
  it('project blends recent and season and applies the factors', () => {
    const games = maps(Array(20).fill(4))
    const p = project(games, 'kills', null, null)
    expect(p.perMap).toBe(4)
    expect(p.maps).toBe(20)
    const withOpp = project(games, 'kills', { team: 'T1', league: 'LCK', maps: 10, allowed: 3, leagueAvg: 4, factor: 0.9 }, null)
    expect(withOpp.perMap).toBeCloseTo(3.6, 12)
    expect(project([], 'kills', null, null).perMap).toBeNull()
  })
})

describe('judge', () => {
  const probs = { over: 0.6, under: 0.4, exact: 0 }
  it('leans when the edge is big enough and the sample is large', () => {
    expect(judge(probs, { over: 0.52, under: 0.48, margin: 0.04 }, 30).verdict).toBe('over')
    expect(judge({ over: 0.4, under: 0.6, exact: 0 }, { over: 0.5, under: 0.5, margin: 0.04 }, 30).verdict).toBe('under')
  })
  it('says No Edge under 4 points, with too few maps, or without odds', () => {
    expect(judge(probs, { over: 0.57, under: 0.43, margin: 0.04 }, 30).verdict).toBe('none')
    const few = judge(probs, { over: 0.5, under: 0.5, margin: 0.04 }, MIN_MAPS - 1)
    expect(few.verdict).toBe('none')
    expect(few.reason).toContain('Only 14 maps')
    expect(judge(probs, null, 30).edgeOver).toBeNull()
  })
  it('a push on a whole-number line is left out of the comparison', () => {
    const j = judge({ over: 0.45, under: 0.35, exact: 0.2 }, { over: 0.5, under: 0.5, margin: 0 }, 30)
    expect(j.overNoPush).toBeCloseTo(0.5625, 12)
    expect(j.edgeOver).toBeCloseTo(0.0625, 12)
    expect(j.verdict).toBe('over')
  })
})
