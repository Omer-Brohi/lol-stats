// The Line Checker model: expected value for a stat, then the chance of going over / under a line.
// Method and numbers: CLAUDE.md → "Projection method". Uses explicit ".ts" imports so Node can run it (scripts/model.ts).
import type { StatKey } from './chart.ts'
import type { Game, RoleAllowed, StatAverages } from './types.ts'
import type { Fair } from './odds.ts'

// ---------- distribution ----------

/**
 * Negative binomial "size" r per stat, for one map. Variance = mean + mean² / r (small r = more spread).
 * pipeline/analysis/dispersion.py showed every stat is more spread out than Poisson (kills 3.2, deaths 11.3,
 * assists 3.7, CS 24 around each player's true average). These are the slightly smaller values that fit the
 * backtest best (`npm run model -- --tune`): our expected value is itself an estimate, which adds a bit of spread.
 */
export const R_MAP: Record<StatKey, number> = { kills: 3.0, deaths: 8.1, assists: 3.5, cs: 22.5 }
/** Same, per map, for series totals: maps of one series move together a little, so a series is more spread out. */
export const R_SERIES_PER_MAP: Record<StatKey, number> = { kills: 2.4, deaths: 5.5, assists: 2.9, cs: 15.2 }

/** A count distribution: negative binomial with size r, or Poisson when r is null. */
export type Dist = { mean: number; r: number | null }

/** Distribution of the total over `maps` maps, given the expected value for one map. */
export function statDist(perMap: number, stat: StatKey, maps: number, poisson = false): Dist {
  const r = maps === 1 ? R_MAP[stat] : maps * R_SERIES_PER_MAP[stat] // sum of NB(r) maps = NB(maps × r)
  return { mean: perMap * maps, r: poisson ? null : r }
}

/** P(X = 0), P(X = 1) ... P(X = maxK). Worked out in logs so big means (CS) don't underflow to 0. */
export function pmf(dist: Dist, maxK: number): number[] {
  const { mean, r } = dist
  const out: number[] = []
  if (mean <= 0) {
    for (let k = 0; k <= maxK; k++) out.push(k === 0 ? 1 : 0)
    return out
  }
  if (r === null) {
    // Poisson: p(0) = e^-mean, p(k+1) = p(k) · mean / (k+1)
    let logP = -mean
    for (let k = 0; k <= maxK; k++) {
      out.push(Math.exp(logP))
      logP += Math.log(mean) - Math.log(k + 1)
    }
    return out
  }
  // Negative binomial: q = r / (r + mean), p(0) = q^r, p(k+1) = p(k) · (k + r) / (k + 1) · (1 - q)
  const q = r / (r + mean)
  let logP = r * Math.log(q)
  const log1q = Math.log1p(-q)
  for (let k = 0; k <= maxK; k++) {
    out.push(Math.exp(logP))
    logP += Math.log(k + r) - Math.log(k + 1) + log1q
  }
  return out
}

export type LineProbs = { over: number; under: number; exact: number }

/** Chance of going over, under, or exactly on the line ("exact" is only possible for a whole-number line). */
export function lineProbs(dist: Dist, line: number): LineProbs {
  const whole = Number.isInteger(line)
  const lastUnder = whole ? line - 1 : Math.floor(line) // biggest count that is under the line
  if (lastUnder < 0) {
    const exact = whole ? pmf(dist, 0)[0] : 0
    return { under: 0, exact, over: Math.max(0, 1 - exact) }
  }
  const probs = pmf(dist, whole ? line : lastUnder)
  const under = Math.min(1, probs.slice(0, lastUnder + 1).reduce((a, b) => a + b, 0))
  const exact = whole ? probs[line] : 0
  return { under, exact, over: Math.max(0, 1 - under - exact) }
}

// ---------- expected value ----------

export const SETTINGS = {
  recentMaps: 10, // recent form = the last 10 maps...
  halfLife: 5, // ...where a map's weight halves every 5 maps back
  recentWeight: 0.3, // blend = 30% recent form + 70% season average (beat 50% and 70% in the backtest)
  seasonK: 10, // the previous year's average counts as 10 extra maps in the season average (beat no mixing for every stat; 5 and 20 score about the same)
  teamK: 20, // opponent factor is pulled toward 1.0 as if it had 20 extra "average" maps (beat 5 and 10)
  champK: 10, // champion average is pulled toward the overall average as if it had 10 extra "average" maps (beat 5)
}
export type Settings = typeof SETTINGS

/** Lean only with at least this edge (4 percentage points)... */
export const MIN_EDGE = 0.04
/** ...and at least this many maps behind the season average (this year's + the previous year's, in the filtered games). */
export const MIN_MAPS = 15

const statValues = (games: Game[], stat: StatKey): number[] =>
  games.map((g) => g[stat]).filter((v): v is number => v !== null)

/** Weighted average of the newest `n` values (input newest first); weight halves every `halfLife` values. */
export function weightedRecent(values: number[], n: number, halfLife: number): number | null {
  const recent = values.slice(0, n)
  if (recent.length === 0) return null
  let total = 0
  let weights = 0
  recent.forEach((v, i) => {
    const w = 0.5 ** (i / halfLife)
    total += w * v
    weights += w
  })
  return total / weights
}

/** The season number: this year's average, mixed with the previous year's so a few early maps don't decide it alone. */
export type Season = {
  avg: number | null // the mix (null = no data)
  year: string // the newest map's calendar year
  maps: number
  yearAvg: number | null
  prevYear: string | null // the year of the newest map before that (null = no earlier maps)
  prevMaps: number
  prevAvg: number | null
  prevWeight: number // how many maps the previous year counts as
  used: number // maps behind the number: this year's + the previous year's
}

/**
 * Average over the newest map's calendar year, plus the previous year's average counted as `seasonK` extra maps.
 * With 2 maps this year it is mostly last year's number, with 100 it is almost only this year's, and it never jumps.
 */
export function seasonAverage(games: Game[], stat: StatKey, s: Settings = SETTINGS): Season {
  const withStat = games.filter((g) => g[stat] !== null)
  const yearOf = (g: Game | undefined) => g?.date.slice(0, 4) ?? null
  const average = (list: Game[]) => (list.length ? statValues(list, stat).reduce((a, b) => a + b, 0) / list.length : null)

  const year = yearOf(withStat[0])
  const current = withStat.filter((g) => yearOf(g) === year)
  const prevYear = yearOf(withStat[current.length]) // newest first, so the next map is the newest earlier one
  const previous = withStat.filter((g) => prevYear !== null && yearOf(g) === prevYear)
  const yearAvg = average(current)
  const prevAvg = average(previous)
  const prevWeight = Math.min(s.seasonK, previous.length) // 3 maps last year never count as 10
  const avg = yearAvg === null ? null : (current.length * yearAvg + prevWeight * (prevAvg ?? 0)) / (current.length + prevWeight)
  return {
    avg, year: year ?? '', maps: current.length, yearAvg, prevYear, prevMaps: previous.length, prevAvg, prevWeight,
    used: current.length + previous.length,
  }
}

/** Pull a ratio toward 1.0: with n real maps and k imaginary "average" ones. n = k → halfway. */
export const shrinkFactor = (n: number, ratio: number, k: number): number => (n * ratio + k) / (n + k)

/** How much one team gives up to one role, compared with its league. */
export type OppFactor = {
  team: string
  league: string // the league whose average it is compared with ("all leagues" when none)
  maps: number
  allowed: number // average the team gives up per map
  leagueAvg: number
  factor: number // after pulling toward 1.0
}

export function opponentFactor(
  team: string, allowed: RoleAllowed | undefined, league: string, leagueAvg: StatAverages | undefined,
  stat: StatKey, s: Settings = SETTINGS,
): OppFactor | null {
  const given = allowed?.[stat]
  const avg = leagueAvg?.[stat]
  if (!allowed || given === null || given === undefined || !avg) return null
  return { team, league, maps: allowed.maps, allowed: given, leagueAvg: avg, factor: shrinkFactor(allowed.maps, given / avg, s.teamK) }
}

export type ChampFactor = { champion: string; maps: number; champAvg: number | null; overall: number; factor: number }

/** The player's numbers on one champion, pulled toward their overall average when there are few maps on it. */
export function championFactor(games: Game[], champion: string, stat: StatKey, s: Settings = SETTINGS): ChampFactor | null {
  const all = statValues(games, stat)
  if (all.length === 0) return null
  const overall = all.reduce((a, b) => a + b, 0) / all.length
  const onChamp = statValues(games.filter((g) => g.champion === champion), stat)
  const champAvg = onChamp.length ? onChamp.reduce((a, b) => a + b, 0) / onChamp.length : null
  if (overall === 0 || champAvg === null) return { champion, maps: onChamp.length, champAvg, overall, factor: 1 }
  const pulled = (onChamp.length * champAvg + s.champK * overall) / (onChamp.length + s.champK)
  return { champion, maps: onChamp.length, champAvg, overall, factor: pulled / overall }
}

export type Projection = {
  perMap: number | null // expected value for one map (null = no data)
  recent: number | null
  season: Season
  blend: number | null
  opp: OppFactor | null
  champ: ChampFactor | null
  maps: number // all maps with this stat in the games given (the sample size for a Lean is season.used)
}

/**
 * Expected value for one map. `games` are the player's maps (newest first), already filtered
 * (Domestic / International, format, and only maps before the predicted game in the backtest).
 */
export function project(games: Game[], stat: StatKey, opp: OppFactor | null, champ: ChampFactor | null, s: Settings = SETTINGS): Projection {
  const values = statValues(games, stat)
  const recent = weightedRecent(values, s.recentMaps, s.halfLife)
  const season = seasonAverage(games, stat, s)
  const blend = recent === null || season.avg === null ? null : s.recentWeight * recent + (1 - s.recentWeight) * season.avg
  const perMap = blend === null ? null : blend * (opp?.factor ?? 1) * (champ?.factor ?? 1)
  return { perMap, recent, season, blend, opp, champ, maps: values.length }
}

// ---------- verdict ----------

export type Verdict = 'over' | 'under' | 'none'
export type Judgement = {
  overNoPush: number // P(Over) if a push (exactly on the line) gives the stake back
  edgeOver: number | null // model minus fair, in probability (0.05 = 5 points); null without odds
  edgeUnder: number | null
  verdict: Verdict
  reason: string
}

/** Compare the model with the fair (margin-free) odds and decide Lean Over / Lean Under / No Edge. */
export function judge(probs: LineProbs, fair: Fair | null, maps: number): Judgement {
  const decided = probs.over + probs.under
  const overNoPush = decided > 0 ? probs.over / decided : 0.5
  if (!fair) return { overNoPush, edgeOver: null, edgeUnder: null, verdict: 'none', reason: 'Enter both Over and Under odds to compare.' }
  const edgeOver = overNoPush - fair.over
  const edgeUnder = (1 - overNoPush) - fair.under
  const pts = (x: number) => `${(x * 100).toFixed(1)}%`
  if (maps < MIN_MAPS) {
    return { overNoPush, edgeOver, edgeUnder, verdict: 'none', reason: `Only ${maps} maps to learn from; a Lean needs at least ${MIN_MAPS}.` }
  }
  if (edgeOver >= MIN_EDGE) return { overNoPush, edgeOver, edgeUnder, verdict: 'over', reason: `The model is ${pts(edgeOver)} above the fair Over price.` }
  if (edgeUnder >= MIN_EDGE) return { overNoPush, edgeOver, edgeUnder, verdict: 'under', reason: `The model is ${pts(edgeUnder)} above the fair Under price.` }
  const best = Math.max(edgeOver, edgeUnder)
  return { overNoPush, edgeOver, edgeUnder, verdict: 'none', reason: `The biggest edge is ${pts(best)}, under the ${pts(MIN_EDGE)} needed for a Lean.` }
}
