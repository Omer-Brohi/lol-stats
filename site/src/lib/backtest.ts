// Backtest: replay past games in date order, predict each one using only earlier days, then score the predictions.
import type { StatKey } from './chart.ts'
import { MIN_MAPS, SETTINGS, championFactor, lineProbs, project, statDist, type Settings } from './projection.ts'
import { TeamTracker, type Allowance } from './teams.ts'
import type { BacktestMode, BacktestResult, CalibrationBucket, Game, Role } from './types.ts'

export const BT_STATS: StatKey[] = ['kills', 'deaths', 'assists', 'cs']
export const BT_MODES: BacktestMode[] = ['map', 'maps12', 'maps13']
const MODE_MAPS: Record<BacktestMode, number> = { map: 1, maps12: 2, maps13: 3 }
const HISTORY = 400 // newest maps handed to the model (enough for this year's and last year's maps)
const NAIVE = 10 // the "last 10" hit rate it is compared with

export type BacktestPlayer = { id: string; position: Role; games: Game[] } // games newest first, as in the player files

export type Prediction = {
  player: string
  key: string // gameId, or series id for series modes
  date: string
  mode: BacktestMode
  stat: StatKey
  perMap: number // expected value per map
  actual: number // what happened (total over the counted maps)
  recent: number[] // the player's last 10 values for this mode, newest first (for the naive hit rate)
}

export type BacktestOptions = { from: string; settings?: Settings; useChampion?: boolean }

/**
 * First day to predict: 1 January of the second year on the site. The oldest year is only there to learn from.
 * So in January 2027 (2025, 2026 and 2027 loaded) the accuracy table still covers all of 2026, not just a few days.
 */
export function backtestFrom(years: number[]): string {
  const second = [...years].sort((a, b) => a - b)[1]
  if (second === undefined) throw new Error(`The backtest needs at least 2 years of games, but meta.json lists: ${years.join(', ')}`)
  return `${second}-01-01`
}

/** Every player's game, oldest first, grouped by day. */
function byDay(players: BacktestPlayer[]): [string, { p: BacktestPlayer; g: Game }[]][] {
  const all = players.flatMap((p) => p.games.map((g) => ({ p, g })))
  all.sort((a, b) => (a.g.date < b.g.date ? -1 : a.g.date > b.g.date ? 1 : a.g.gameId < b.g.gameId ? -1 : 1))
  const days = new Map<string, { p: BacktestPlayer; g: Game }[]>()
  for (const item of all) {
    const day = item.g.date.slice(0, 10)
    const list = days.get(day)
    if (list) list.push(item)
    else days.set(day, [item])
  }
  return [...days]
}

/** The total over maps 1..n of a series, or null if the player missed a map, the data is partial, or the series is too short. */
function seriesTotal(maps: Map<number, Game>, n: number, stat: StatKey): number | null {
  let total = 0
  for (let m = 1; m <= n; m++) {
    const v = maps.get(m)?.[stat]
    if (v === null || v === undefined) return null
    total += v
  }
  return total
}

/** Which counted mode a series takes part in: maps 1+2 for Bo3 and Bo5, maps 1-3 only for Bo5 (a Bo3 may stop after 2). */
const seriesModes = (format: string | null | undefined): BacktestMode[] =>
  format === 'Bo5' ? ['maps12', 'maps13'] : format === 'Bo3' ? ['maps12'] : []

/**
 * Predict every map (and every Bo3 / Bo5 series) from `from` onward. For each day, predictions use only
 * maps from earlier days, including the opponent factors, so nothing from the future leaks in.
 */
export function runBacktest(players: BacktestPlayer[], opts: BacktestOptions): Prediction[] {
  const s = opts.settings ?? SETTINGS
  const useChampion = opts.useChampion ?? true
  const tracker = new TeamTracker()
  const history = new Map<string, Game[]>() // per player, oldest first
  const seriesHistory = new Map<string, number[]>() // per player + mode + stat: series totals, oldest first
  const seriesMaps = new Map<string, Map<number, Game>>() // per player + series id: map number → game
  for (const p of players) {
    for (const g of p.games) {
      if (!g.series) continue
      const key = `${p.id}|${g.series.id}`
      if (!seriesMaps.has(key)) seriesMaps.set(key, new Map())
      seriesMaps.get(key)!.set(g.series.map, g)
    }
  }
  const out: Prediction[] = []
  const lastValues = (list: number[]) => list.slice(-NAIVE).reverse()

  for (const [day, items] of byDay(players)) {
    const newSeries: { pid: string; mode: BacktestMode; stat: StatKey; total: number }[] = []
    for (const { p, g } of items) {
      const past = history.get(p.id) ?? []
      if (day >= opts.from && past.length >= MIN_MAPS) {
        const newestFirst = past.slice(-HISTORY).reverse()
        for (const stat of BT_STATS) {
          const opp = tracker.factor(g.opponentTeam, p.position, stat, s)
          // per map
          const actual = g[stat]
          if (actual !== null) {
            const champ = useChampion ? championFactor(newestFirst, g.champion, stat, s) : null
            const proj = project(newestFirst, stat, opp, champ, s)
            if (proj.perMap !== null && proj.season.used >= MIN_MAPS) {
              const recent = newestFirst.map((x) => x[stat]).filter((v): v is number => v !== null).slice(0, NAIVE)
              out.push({ player: p.id, key: g.gameId, date: day, mode: 'map', stat, perMap: proj.perMap, actual, recent })
            }
          }
          // series, predicted on the day of map 1 (champions differ by map, so no champion factor here)
          if (g.series?.map === 1) {
            const proj = project(newestFirst, stat, opp, null, s)
            for (const mode of seriesModes(g.series.format)) {
              const total = seriesTotal(seriesMaps.get(`${p.id}|${g.series.id}`)!, MODE_MAPS[mode], stat)
              if (total === null || proj.perMap === null || proj.season.used < MIN_MAPS) continue
              const recent = lastValues(seriesHistory.get(`${p.id}|${mode}|${stat}`) ?? [])
              out.push({ player: p.id, key: g.series.id, date: day, mode, stat, perMap: proj.perMap, actual: total, recent })
            }
          }
        }
      }
      // series totals join the history once the day is over (the "last 10" baseline for series modes)
      if (g.series?.map === 1) {
        for (const mode of seriesModes(g.series.format)) {
          for (const stat of BT_STATS) {
            const total = seriesTotal(seriesMaps.get(`${p.id}|${g.series.id}`)!, MODE_MAPS[mode], stat)
            if (total !== null) newSeries.push({ pid: p.id, mode, stat, total })
          }
        }
      }
    }
    // Only now, after every prediction for the day, does the day's data become "the past"
    for (const { p, g } of items) {
      const list = history.get(p.id)
      if (list) list.push(g)
      else history.set(p.id, [g])
      if (g.opponentTeam) tracker.add(allowance(p, g))
    }
    for (const n of newSeries) {
      const key = `${n.pid}|${n.mode}|${n.stat}`
      const list = seriesHistory.get(key)
      if (list) list.push(n.total)
      else seriesHistory.set(key, [n.total])
    }
  }
  return out
}

/** A player's map as "what the opposing team gave up to this role". */
export const allowance = (p: BacktestPlayer, g: Game): Allowance => ({
  gameId: g.gameId, date: g.date, team: g.opponentTeam!, league: g.league, isInternational: g.isInternational,
  role: p.position, kills: g.kills, deaths: g.deaths, assists: g.assists, cs: g.cs,
})

/** Feed every map, oldest first, into a fresh tracker (for teams.json). */
export function trackAll(players: BacktestPlayer[]): TeamTracker {
  const tracker = new TeamTracker()
  for (const [, items] of byDay(players)) for (const { p, g } of items) if (g.opponentTeam) tracker.add(allowance(p, g))
  return tracker
}

// ---------- scoring ----------

export type Scored = { p: number; hit: boolean; naive: number | null }

/** Lines a book might offer near the prediction: the nearest .5 line, plus 2 steps either side (1 for kills, ~25 for CS). */
export function testLines(mean: number, r: number): number[] {
  const sd = Math.sqrt(mean + (mean * mean) / r)
  const step = Math.max(1, Math.round(sd / 2))
  const base = Math.floor(mean) + 0.5
  return [-2, -1, 0, 1, 2].map((k) => base + k * step).filter((l) => l > 0)
}

/** Every prediction checked against its test lines. */
export function scoreLines(preds: Prediction[], poisson = false): Scored[] {
  const out: Scored[] = []
  for (const pr of preds) {
    const maps = MODE_MAPS[pr.mode]
    const nb = statDist(pr.perMap, pr.stat, maps)
    const dist = poisson ? statDist(pr.perMap, pr.stat, maps, true) : nb
    for (const line of testLines(nb.mean, nb.r!)) {
      const naive = pr.recent.length ? pr.recent.filter((v) => v > line).length / pr.recent.length : null
      out.push({ p: lineProbs(dist, line).over, hit: pr.actual > line, naive })
    }
  }
  return out
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)

/** Average squared miss: 0 is perfect, 0.25 is a coin flip's score. */
export const brier = (xs: { p: number; hit: boolean }[]): number => mean(xs.map((x) => (x.p - (x.hit ? 1 : 0)) ** 2))

/** Average "surprise": punishes confident misses hard. Lower is better. */
export const logLoss = (xs: { p: number; hit: boolean }[]): number =>
  mean(xs.map((x) => -Math.log(Math.min(1 - 1e-9, Math.max(1e-9, x.hit ? x.p : 1 - x.p)))))

/** Group by predicted chance (0-10%, 10-20%...) and compare with how often it really went over. Empty groups are left out. */
export function calibrationBuckets(xs: { p: number; hit: boolean }[], width = 0.1): CalibrationBucket[] {
  const count = Math.round(1 / width)
  const groups: { p: number; hit: boolean }[][] = Array.from({ length: count }, () => [])
  for (const x of xs) groups[Math.min(count - 1, Math.floor(x.p / width))].push(x)
  return groups.flatMap((g, i) => g.length === 0 ? [] : [{
    from: round(i * width), to: round((i + 1) * width), n: g.length,
    avgPredicted: round(mean(g.map((x) => x.p))), hitRate: round(g.filter((x) => x.hit).length / g.length),
  }])
}

const round = (x: number) => Math.round(x * 10000) / 10000

/** The numbers saved in backtest.json for one stat and mode. */
export function summarize(preds: Prediction[]): BacktestResult {
  const nb = scoreLines(preds)
  const po = scoreLines(preds, true)
  const withNaive = nb.filter((x) => x.naive !== null)
  return {
    predictions: preds.length,
    lines: nb.length,
    brier: round(brier(withNaive)), // the same lines as the naive score, so the two compare fairly
    brierNaive: round(brier(withNaive.map((x) => ({ p: x.naive!, hit: x.hit })))),
    logLossNB: round(logLoss(nb)),
    logLossPoisson: round(logLoss(po)),
    buckets: calibrationBuckets(nb),
  }
}
