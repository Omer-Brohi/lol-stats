// Tournament pages: the list (filter + group) and the player leaderboard.
import { averages, type Averages } from './recent'
import { barAverage, isSeriesMode, makeBars, selectUnits, type CountBy } from './series'
import type { Game, TournamentGame, TournamentPlayer, TournamentSummary } from './types'

// ---- the list page ----

export type TypeFilter = 'all' | 'international' | 'domestic'
export const TYPE_FILTERS: { key: TypeFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'international', label: 'International' },
  { key: 'domestic', label: 'Domestic' },
]

export type ListFilter = { type: TypeFilter; year: number | 'all'; league: string | 'all' }

export function filterTournaments(list: TournamentSummary[], f: ListFilter): TournamentSummary[] {
  return list.filter((t) =>
    (f.type === 'all' || (f.type === 'international') === t.isInternational) &&
    (f.year === 'all' || t.year === f.year) &&
    (f.league === 'all' || t.league === f.league))
}

export type LeagueGroup = { league: string; isInternational: boolean; items: TournamentSummary[] }
export type YearGroup = { year: number; groups: LeagueGroup[] }

/** Years newest first. In each year the international leagues come first, then the others A-Z. Tournaments are newest first. */
export function groupTournaments(list: TournamentSummary[]): YearGroup[] {
  const years = [...new Set(list.map((t) => t.year))].sort((a, b) => b - a)
  return years.map((year) => {
    const inYear = list.filter((t) => t.year === year)
    const leagues = [...new Set(inYear.map((t) => t.league))]
    const groups = leagues.map((league) => {
      const items = inYear.filter((t) => t.league === league)
        .sort((a, b) => (a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : a.name.localeCompare(b.name)))
      return { league, isInternational: items[0].isInternational, items }
    })
    groups.sort((a, b) => Number(b.isInternational) - Number(a.isInternational) || a.league.localeCompare(b.league))
    return { year, groups }
  })
}

/** "2026-06-01 – 2026-08-30", or one date when it's a single day. */
export const dateRange = (t: Pick<TournamentSummary, 'startDate' | 'endDate'>): string =>
  t.startDate === t.endDate ? t.startDate : `${t.startDate} – ${t.endDate}`

// ---- the leaderboard ----

export type Role = 'all' | 'top' | 'jng' | 'mid' | 'bot' | 'sup'
export const ROLE_FILTERS: { key: Role; label: string }[] = [
  { key: 'all', label: 'All roles' },
  { key: 'top', label: 'Top' },
  { key: 'jng', label: 'Jungle' },
  { key: 'mid', label: 'Mid' },
  { key: 'bot', label: 'Bot' },
  { key: 'sup', label: 'Support' },
]

export type LeaderSort = 'games' | 'winRate' | 'kills' | 'deaths' | 'assists' | 'kda' | 'cs'

export type LeaderRow = {
  player: TournamentPlayer
  /** Maps (per map) or series (series modes) that count. */
  games: number
  wins: number
  losses: number
  winRate: number | null
  kills: number | null // per map, or per series (added up over the counted maps)
  deaths: number | null
  assists: number | null
  cs: number | null
  kda: number | null
}

/** The tournament file keeps a slimmer game; fill in the rest so the series helpers can be reused. */
const toGame = (g: TournamentGame): Game => ({
  ...g, league: '', tournamentKey: '', isInternational: false, side: '', gameLength: null, opponent: null,
})

/** One player's numbers. Per map: plain averages. Series modes: each series counts once, with the stat added up over the counted maps
 *  (a series is skipped when the player missed a counted map, the series was too short, or a stat is missing). */
export function playerRow(player: TournamentPlayer, mode: CountBy): LeaderRow {
  const games = player.games.map(toGame)
  if (!isSeriesMode(mode)) {
    const a: Averages = averages(games)
    return { player, games: a.games, wins: a.wins, losses: a.losses, winRate: a.winRate, kills: a.kills, deaths: a.deaths, assists: a.assists, cs: a.cs, kda: a.kda }
  }
  const units = selectUnits(games, mode, 'all', 'all')
  const bars = (stat: 'kills' | 'deaths' | 'assists' | 'cs') => makeBars(units, mode, stat)
  const [k, d, a, c] = (['kills', 'deaths', 'assists', 'cs'] as const).map((s) => barAverage(bars(s)))
  const counted = bars('kills').map((b) => b.status === 'ok')
  const done = units.filter((_, i) => counted[i])
  const wins = done.filter((u) => u.series!.wins > u.series!.losses).length
  const decided = done.filter((u) => u.series!.wins !== u.series!.losses).length
  // KDA from the averages: (kills + assists) / deaths, the same ratio as from totals
  const kda = k.avg === null || a.avg === null || d.avg === null ? null : d.avg === 0 ? Infinity : (k.avg + a.avg) / d.avg
  return {
    player, games: done.length, wins, losses: decided - wins, winRate: decided ? wins / decided : null,
    kills: k.avg, deaths: d.avg, assists: a.avg, cs: c.avg, kda,
  }
}

/** Rows for every player in the role, with at least `minGames` counted maps / series. Not sorted. */
export function leaderboard(players: TournamentPlayer[], mode: CountBy, role: Role, minGames: number): LeaderRow[] {
  return players
    .filter((p) => role === 'all' || p.position === role)
    .map((p) => playerRow(p, mode))
    .filter((r) => r.games >= minGames && r.games > 0)
}

/** Sorts a copy. Rows with no value for the column always go last. Ties: more games, then name A-Z. */
export function sortLeaderboard(rows: LeaderRow[], by: LeaderSort, direction: 'desc' | 'asc' = 'desc'): LeaderRow[] {
  const sign = direction === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const x = a[by], y = b[by]
    if (x === null && y !== null) return 1
    if (y === null && x !== null) return -1
    if (x !== null && y !== null && x !== y) return sign * (x - y) // Infinity ("Perfect" KDA) works too
    return b.games - a.games || a.player.name.trim().localeCompare(b.player.name.trim())
  })
}
