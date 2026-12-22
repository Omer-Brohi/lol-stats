// Builds the Line Checker's data from the player files: teams.json (what each team gives up per role)
// and backtest.json (how well the model's chances matched what really happened).
//
//   cd site && npm run model            (after `python pipeline/run.py`)
//   npm run model -- --tune             also prints the settings comparison used to pick the defaults
//
// Node 24 runs this TypeScript file directly; no extra tool needed.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BT_MODES, BT_STATS, backtestFrom, runBacktest, scoreLines, brier, summarize, trackAll, type BacktestPlayer, type Prediction } from '../src/lib/backtest.ts'
import { R_MAP, R_SERIES_PER_MAP, SETTINGS, type Settings } from '../src/lib/projection.ts'
import type { BacktestFile, Meta, PlayerFile, Role } from '../src/lib/types.ts'

const DATA = join(import.meta.dirname, '..', 'public', 'data')
const ROLES = new Set(['top', 'jng', 'mid', 'bot', 'sup'])
const MODE_MAPS = { map: 1, maps12: 2, maps13: 3 } as const

function loadPlayers(): BacktestPlayer[] {
  const dir = join(DATA, 'players')
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')
  if (files.length < 100) throw new Error(`Only ${files.length} player files in ${dir}. Run python pipeline/run.py first.`)
  const players: BacktestPlayer[] = []
  for (const f of files) {
    const p = JSON.parse(readFileSync(join(dir, f), 'utf-8')) as PlayerFile
    if (ROLES.has(p.position)) players.push({ id: p.id, position: p.position as Role, games: p.games })
  }
  return players
}

const write = (name: string, data: unknown) => writeFileSync(join(DATA, name), JSON.stringify(data))
const pct = (x: number) => `${(x * 100).toFixed(1)}%`

/** Log of the gamma function (Lanczos approximation), for the r fit below. */
function lgamma(x: number): number {
  const c = [76.18009172947146, -86.5053203294168, 24.01409824083091, -1.231739572450155, 0.00120865097387, -0.5395239384953e-5]
  let y = x
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  let ser = 1.00000000019
  for (const ci of c) ser += ci / ++y
  return -tmp + Math.log((2.506628274631 * ser) / x)
}

/** The size r (per map) that fits the backtest's predictions best: tells us whether R_MAP should be wider. */
function fitR(preds: Prediction[]): number {
  let best = 0
  let bestLl = -Infinity
  for (let r = 0.5; r <= 200; r *= 1.05) {
    let ll = 0
    for (const p of preds) {
      const maps = MODE_MAPS[p.mode]
      const m = p.perMap * maps
      const size = r * maps
      const x = p.actual
      if (m <= 0) continue
      ll += lgamma(x + size) - lgamma(size) - lgamma(x + 1) + size * Math.log(size / (size + m)) + x * Math.log(m / (size + m))
    }
    if (ll > bestLl) { bestLl = ll; best = r }
  }
  return best
}

function main(): void {
  const started = Date.now()
  const players = loadPlayers()
  const latest = players.flatMap((p) => p.games.slice(0, 1).map((g) => g.date)).sort().at(-1)!
  const meta = JSON.parse(readFileSync(join(DATA, 'meta.json'), 'utf-8')) as Meta
  const from = backtestFrom(meta.years)
  console.log(`${players.length} players, newest map ${latest}. Backtest predicts every map from ${from}.`)

  // teams.json: the state after every map, teams that played in the last year
  const since = new Date(Date.parse(latest.slice(0, 10)) - 365 * 86400000).toISOString().slice(0, 10)
  const teams = trackAll(players).snapshot(new Date().toISOString().slice(0, 19) + 'Z', since)
  write('teams.json', teams)
  console.log(`Wrote teams.json: ${teams.teams.length} teams, ${Object.keys(teams.leagues).length} leagues.`)

  const preds = runBacktest(players, { from })
  const file: BacktestFile = {
    generatedAt: new Date().toISOString().slice(0, 19) + 'Z', from, to: latest.slice(0, 10),
    settings: { ...SETTINGS, useChampion: true }, stats: {},
  }
  console.log('\nstat     mode    predictions  Brier model / naive   log-loss NB / Poisson   calibration (predicted → real)')
  for (const stat of BT_STATS) {
    file.stats[stat] = {}
    for (const mode of BT_MODES) {
      const subset = preds.filter((p) => p.stat === stat && p.mode === mode)
      if (subset.length === 0) continue
      const res = summarize(subset)
      file.stats[stat][mode] = res
      const cal = res.buckets.filter((b) => b.n >= 200).map((b) => `${pct(b.avgPredicted)}→${pct(b.hitRate)}`).join(' ')
      console.log(`${stat.padEnd(8)} ${mode.padEnd(7)} ${String(res.predictions).padStart(11)}  ${res.brier.toFixed(4)} / ${res.brierNaive.toFixed(4)}       ${res.logLossNB.toFixed(4)} / ${res.logLossPoisson.toFixed(4)}         ${cal}`)
    }
  }
  write('backtest.json', file)
  console.log(`\nWrote backtest.json (${preds.length} predictions).`)

  if (process.argv.includes('--tune')) tune(players, from, preds)
  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)} s.`)
}

/** Compare a few settings on the per-map predictions (lower Brier = better) and fit r on the predictions. */
function tune(players: BacktestPlayer[], from: string, base: Prediction[]): void {
  console.log('\nBest-fitting r per map on the backtest (current R_MAP / R_SERIES_PER_MAP in brackets):')
  for (const stat of BT_STATS) {
    const map = fitR(base.filter((p) => p.stat === stat && p.mode === 'map'))
    const series = fitR(base.filter((p) => p.stat === stat && p.mode !== 'map'))
    console.log(`  ${stat.padEnd(8)} map ${map.toFixed(1)} (${R_MAP[stat]})   series ${series.toFixed(1)} (${R_SERIES_PER_MAP[stat]})`)
  }
  const tries: [string, Partial<Settings>, boolean][] = [
    ['default', {}, true],
    ['no champion factor', {}, false],
    ['recentWeight 0.3', { recentWeight: 0.3 }, true],
    ['recentWeight 0.7', { recentWeight: 0.7 }, true],
    ['halfLife 3', { halfLife: 3 }, true],
    ['halfLife 10', { halfLife: 10 }, true],
    ['seasonK 0', { seasonK: 0 }, true],
    ['seasonK 5', { seasonK: 5 }, true],
    ['seasonK 20', { seasonK: 20 }, true],
    ['teamK 5', { teamK: 5 }, true],
    ['teamK 20', { teamK: 20 }, true],
    ['champK 10', { champK: 10 }, true],
  ]
  console.log('\nPer-map Brier by setting (kills / deaths / assists / cs):')
  for (const [label, change, useChampion] of tries) {
    const preds = runBacktest(players, { from, settings: { ...SETTINGS, ...change }, useChampion }).filter((p) => p.mode === 'map')
    const scores = BT_STATS.map((s) => brier(scoreLines(preds.filter((p) => p.stat === s))).toFixed(4))
    console.log(`  ${label.padEnd(20)} ${scores.join(' / ')}`)
  }
}

main()
