import { describe, expect, it } from 'vitest'
import { backtestFrom, brier, calibrationBuckets, logLoss, runBacktest, testLines, trackAll, type BacktestPlayer } from './backtest'
import { TeamTracker, factorFromFile, type Allowance } from './teams'
import type { Game } from './types'

const day = (i: number) => new Date(Date.UTC(2025, 10, 1) + i * 86400000).toISOString().slice(0, 10)

/** Player `id` plays one map a day against `opp` (kills = i % 7), plus a Bo3 (maps 1 and 2) on the last day. Newest first. */
function player(id: string, team: string, opp: string, days: number): BacktestPlayer {
  const games: Game[] = []
  for (let i = 0; i < days; i++) {
    games.push({
      gameId: `${team}-${i}`, date: `${day(i)} 10:00:00`, league: 'LCK', tournamentKey: 't', isInternational: false,
      side: 'Blue', result: 1, champion: i % 2 ? 'Ahri' : 'Azir', kills: i % 7, deaths: 2, assists: 6, cs: 250,
      gameLength: 1800, opponentTeam: opp, opponent: null,
      series: { id: `s${i}`, map: 1, format: 'Bo1', maps: 1, wins: 1, losses: 0 },
    })
  }
  const last = days
  for (const map of [1, 2]) {
    games.push({
      ...games[0], gameId: `${team}-bo3-${map}`, date: `${day(last)} 1${map}:00:00`, kills: 3 + map,
      series: { id: `bo3-${team < opp ? team : opp}`, map, format: 'Bo3', maps: 2, wins: 2, losses: 0 },
    })
  }
  return { id, position: 'mid', games: games.reverse() }
}

const allowance = (over: Partial<Allowance>): Allowance => ({
  gameId: 'g', date: '2026-01-01 10:00:00', team: 'T1', league: 'LCK', isInternational: false, role: 'mid',
  kills: 4, deaths: 3, assists: 6, cs: 250, ...over,
})

describe('TeamTracker', () => {
  it('averages what a team gives up and forgets maps beyond the window', () => {
    const t = new TeamTracker()
    for (let i = 0; i < 25; i++) t.add(allowance({ gameId: `g${i}`, kills: i < 5 ? 100 : 2 }))
    expect(t.allowed('T1', 'mid')).toMatchObject({ maps: 20, kills: 2 }) // the five 100-kill maps dropped out
  })
  it('home league ignores international maps; only-international teams fall back to all leagues', () => {
    const t = new TeamTracker()
    t.add(allowance({ gameId: 'a', league: 'LPL', team: 'BLG', kills: 6 }))
    t.add(allowance({ gameId: 'b', league: 'WLDs', team: 'BLG', isInternational: true, kills: 2 }))
    t.add(allowance({ gameId: 'c', league: 'WLDs', team: 'BLG', isInternational: true, kills: 2 }))
    t.add(allowance({ gameId: 'd', league: 'WLDs', team: 'NEW', isInternational: true, kills: 2 }))
    expect(t.homeLeague('BLG')).toBe('LPL')
    expect(t.factor('BLG', 'mid', 'kills')!.league).toBe('LPL') // compared with LPL, not with Worlds
    expect(t.homeLeague('NEW')).toBeNull()
    expect(t.factor('NEW', 'mid', 'kills')!.league).toBe('all leagues')
    expect(t.factor(null, 'mid', 'kills')).toBeNull()
  })
  it('the saved teams.json gives the same factor as the tracker', () => {
    const players = [player('a', 'T1', 'GEN', 30), player('b', 'GEN', 'T1', 30)]
    const tracker = trackAll(players)
    const file = tracker.snapshot('now', '2000-01-01')
    expect(file.teams.map((t) => t.name).sort()).toEqual(['GEN', 'T1'])
    expect(factorFromFile(file, 'T1', 'mid', 'kills')!.factor).toBeCloseTo(tracker.factor('T1', 'mid', 'kills')!.factor, 2)
  })
})

describe('backtestFrom', () => {
  it('uses the oldest year only to learn from', () => {
    expect(backtestFrom([2025, 2026])).toBe('2026-01-01') // also on 1 January 2027, before the first game
    expect(backtestFrom([2025, 2026, 2027])).toBe('2026-01-01') // early 2027: all of 2026 is still tested
    expect(backtestFrom([2026, 2027])).toBe('2027-01-01') // once 2025 has left the site
    expect(() => backtestFrom([2027])).toThrow('at least 2 years')
  })
})

describe('runBacktest', () => {
  const players = () => [player('a', 'T1', 'GEN', 40), player('b', 'GEN', 'T1', 40)]

  it('predicts maps and series once there are enough earlier maps', () => {
    const preds = runBacktest(players(), { from: '2000-01-01' })
    const map = preds.filter((p) => p.mode === 'map' && p.stat === 'kills' && p.player === 'a')
    expect(map.length).toBe(40 + 2 - 15) // every map after the first 15
    const series = preds.filter((p) => p.mode === 'maps12' && p.stat === 'kills' && p.player === 'a')
    expect(series).toHaveLength(1)
    expect(series[0].actual).toBe(4 + 5)
  })

  it('never peeks: changing a later game (or another game the same day) leaves earlier predictions alone', () => {
    const before = runBacktest(players(), { from: '2000-01-01' })
    const changed = players()
    changed[1].games[0].kills = 99 // b's last map (on the last day)
    changed[0].games[5].kills = 50 // a's map from a few days before the end
    const after = runBacktest(changed, { from: '2000-01-01' })
    const changedDay = changed[0].games[5].date.slice(0, 10)
    const early = (list: typeof before) => list.filter((p) => p.date <= changedDay && p.key !== changed[0].games[5].gameId)
    expect(early(after)).toEqual(early(before))
    expect(after).not.toEqual(before) // later predictions do see the change
  })
})

describe('scoring', () => {
  it('brier and log loss', () => {
    expect(brier([{ p: 1, hit: true }, { p: 0.5, hit: false }])).toBeCloseTo(0.125, 12)
    expect(logLoss([{ p: 0.5, hit: true }])).toBeCloseTo(Math.log(2), 12)
  })
  it('calibration buckets', () => {
    const xs = [{ p: 0.55, hit: true }, { p: 0.58, hit: false }, { p: 0.91, hit: true }]
    expect(calibrationBuckets(xs)).toEqual([
      { from: 0.5, to: 0.6, n: 2, avgPredicted: 0.565, hitRate: 0.5 },
      { from: 0.9, to: 1, n: 1, avgPredicted: 0.91, hitRate: 1 },
    ])
  })
  it('test lines sit on .5 around the prediction', () => {
    expect(testLines(4.3, 3.2)).toEqual([0.5, 2.5, 4.5, 6.5, 8.5]) // sd ≈ 3.2, so steps of 2
    expect(testLines(0.8, 3.2)).toEqual([0.5, 1.5, 2.5])
    expect(testLines(250, 24)[2]).toBe(250.5)
  })
})
