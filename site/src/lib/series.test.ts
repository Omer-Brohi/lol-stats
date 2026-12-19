import { describe, expect, it } from 'vitest'
import { barAverage, countText, countedMaps, countedValues, groupSeries, makeBar, mapsText, selectUnits, unitGames, leftOutGames } from './series'
import type { Game } from './types'

/** One map. `id` + `map` + `format` place it in a series; wins/losses are the series score. */
const map = (
  id: string, mapNo: number, format: 'Bo1' | 'Bo3' | 'Bo5' | null, score: [number, number], maps: number,
  kills: number | null = 2, date = '2026-01-01', opponent = 'Gen.G',
): Game => ({
  gameId: `${id}-${mapNo}`, date: `${date} 10:0${mapNo}:00`, league: 'LCK', tournamentKey: 'k', isInternational: false,
  side: 'Blue', result: 1, champion: 'Ahri', kills, deaths: 1, assists: 3, cs: 300, gameLength: 1800,
  opponentTeam: opponent, opponent: null,
  series: { id, map: mapNo, format, maps, wins: score[0], losses: score[1] },
})

// newest first, like the player files
const bo5 = [4, 3, 2, 1].map((n) => map('S5', n, 'Bo5', [3, 1], 4, n * 3, '2026-03-02')) // kills 12, 9, 6, 3 (map 4 first)
const bo3Full = [3, 2, 1].map((n) => map('S3', n, 'Bo3', [1, 2], 3, n, '2026-02-01')) // kills 3, 2, 1: lost 1-2
const bo3Sweep = [2, 1].map((n) => map('S2', n, 'Bo3', [2, 0], 2, 10 + n, '2026-01-10')) // 12, 11
const bo1 = [map('S1', 1, 'Bo1', [1, 0], 1, 7, '2026-01-05')]
const unclear = [map('SX', 2, null, [1, 1], 2, 5, '2026-01-04')]
const all: Game[] = [...bo5, ...bo3Full, ...bo1, ...bo3Sweep, ...unclear]

describe('groupSeries', () => {
  it('groups maps by series, newest first, and leaves out Bo1 and unclear formats', () => {
    const groups = groupSeries(all)
    expect(groups.map((g) => g.id)).toEqual(['S5', 'S3', 'S2'])
    expect(groups[0].games.map((g) => g.series!.map)).toEqual([1, 2, 3, 4]) // in map order
    expect(groups[0]).toMatchObject({ format: 'Bo5', wins: 3, losses: 1, maps: 4, opponentTeam: 'Gen.G' })
  })
  it('counts the maps series view leaves out', () => expect(leftOutGames(all)).toBe(2))
})

describe('countedMaps (Auto)', () => {
  const [s5, s3] = groupSeries(all)
  it('Bo3 counts maps 1+2, Bo5 counts maps 1-3', () => {
    expect(countedMaps('auto', s3)).toEqual([1, 2])
    expect(countedMaps('auto', s5)).toEqual([1, 2, 3])
  })
  it('other modes', () => {
    expect(countedMaps('maps12', s5)).toEqual([1, 2])
    expect(countedMaps('maps13', s3)).toEqual([1, 2, 3])
    expect(countedMaps('full', s5)).toEqual([1, 2, 3, 4])
  })
})

describe('mapsText', () => {
  it('reads naturally', () => {
    expect(mapsText([1])).toBe('map 1')
    expect(mapsText([1, 2])).toBe('maps 1+2')
    expect(mapsText([1, 2, 3, 4])).toBe('maps 1-4')
  })
})

describe('selectUnits', () => {
  it('series modes: Last N counts series, not maps', () => {
    const units = selectUnits(all, 'auto', 'all', 2 as never)
    expect(units.map((u) => u.key)).toEqual(['S5', 'S3'])
    expect(unitGames(units)).toHaveLength(7) // 4 + 3 maps, newest first
    expect(unitGames(units)[0].gameId).toBe('S5-4')
  })
  it('format filter keeps one format', () => {
    expect(selectUnits(all, 'full', 'Bo3', 'all').map((u) => u.key)).toEqual(['S3', 'S2'])
    expect(selectUnits(all, 'full', 'Bo5', 'all').map((u) => u.key)).toEqual(['S5'])
  })
  it('per map: every map counts, and the filter keeps only maps of that format', () => {
    expect(selectUnits(all, 'map', 'all', 'all')).toHaveLength(all.length)
    expect(selectUnits(all, 'map', 'Bo5', 'all')).toHaveLength(4)
    expect(selectUnits(all, 'map', 'all', 5)).toHaveLength(5)
  })
})

describe('makeBar', () => {
  const [s5, s3, s2] = selectUnits(all, 'full', 'all', 'all')
  it('adds the stat up over the counted maps', () => {
    expect(makeBar(s5, 'auto', 'kills').value).toBe(3 + 6 + 9) // Bo5: maps 1-3
    expect(makeBar(s3, 'auto', 'kills').value).toBe(1 + 2) // Bo3: maps 1+2
    expect(makeBar(s5, 'full', 'kills').value).toBe(3 + 6 + 9 + 12)
    expect(makeBar(s5, 'maps12', 'assists').value).toBe(6)
  })
  it('tooltip names format, opponent, score and maps', () => {
    expect(makeBar(s5, 'auto', 'kills').tip).toBe('2026-03-02 · Bo5 vs Gen.G, won 3-1, maps 1-3: 18 kills')
    expect(makeBar(s3, 'maps12', 'kills').tip).toContain('Bo3 vs Gen.G, lost 1-2, maps 1+2')
  })
  it('Maps 1-3 on a 2-map series is a grey "no map 3" bar that does not count', () => {
    const bar = makeBar(s2, 'maps13', 'kills')
    expect(bar).toMatchObject({ status: 'short', value: null, note: 'no map 3' })
    expect(countedValues([bar, makeBar(s3, 'maps13', 'kills')])).toEqual([null, 6])
  })
  it('a map the player sat out leaves the series out', () => {
    const subbed = { ...s5, games: s5.games.filter((g) => g.series!.map !== 2) }
    expect(makeBar(subbed, 'auto', 'kills')).toMatchObject({ status: 'missed', value: null, note: 'no map 2' })
  })
  it('a missing stat (partial data) in a counted map gives no total instead of a low one', () => {
    const partial = { ...s5, games: s5.games.map((g) => (g.series!.map === 3 ? { ...g, kills: null } : g)) }
    expect(makeBar(partial, 'auto', 'kills')).toMatchObject({ status: 'nodata', value: null })
    expect(makeBar(partial, 'maps12', 'kills').value).toBe(9) // map 3 isn't counted here
  })
  it('per map bars are single games', () => {
    const [first] = selectUnits(all, 'map', 'all', 1 as never)
    expect(makeBar(first, 'map', 'kills')).toMatchObject({ status: 'ok', value: 12 })
    expect(makeBar(first, 'map', 'kills').tip).toContain('Bo5 · map 4')
  })
})

describe('barAverage', () => {
  const units = selectUnits(all, 'full', 'all', 'all') // S5 (kills 3,6,9,12), S3 (1,2,3), S2 (11,12)
  it('averages the series totals', () => {
    const r = barAverage(units.map((u) => makeBar(u, 'auto', 'kills'))) // 18, 3, 23
    expect(r.counted).toBe(3)
    expect(r.avg).toBeCloseTo((18 + 3 + 23) / 3)
  })
  it('skips grey bars instead of counting them as 0', () => {
    const r = barAverage(units.map((u) => makeBar(u, 'maps13', 'kills'))) // 18, 6, short
    expect(r).toMatchObject({ counted: 2, left: 1 })
    expect(r.avg).toBe(12)
  })
  it('is null with nothing to count', () => expect(barAverage([]).avg).toBeNull())
  it('has words for each mode', () => {
    expect(countText('maps13')).toBe('maps 1-3')
    expect(countText('auto')).toBe('auto')
  })
})
