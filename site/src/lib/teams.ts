// What each team gives up to each role, kept up to date map by map.
// The backtest feeds it maps in date order (so it only knows the past); scripts/model.ts then saves the final state as teams.json.
import type { StatKey } from './chart.ts'
import { opponentFactor, SETTINGS, type OppFactor, type Settings } from './projection.ts'
import type { Role, RoleAllowed, StatAverages, TeamEntry, TeamsFile } from './types.ts'

export const ROLES: Role[] = ['top', 'jng', 'mid', 'bot', 'sup']
export const TEAM_WINDOW = 20 // a team's last 20 maps (rosters change, so older maps say less)
export const LEAGUE_WINDOW = 300 // a league's last 300 maps per role
export const OVERALL_WINDOW = 3000
const STATS: StatKey[] = ['kills', 'deaths', 'assists', 'cs']

/** One player's numbers in one map, seen as what the opposing `team` gave up to that role. */
export type Allowance = {
  gameId: string
  date: string
  team: string // the team that gave it up (the player's opponent)
  league: string
  isInternational: boolean
  role: Role
  kills: number | null
  deaths: number | null
  assists: number | null
  cs: number | null
}

/** Running averages over the newest `size` items (old ones drop out). */
class Window {
  private items: Allowance[] = []
  private sums = { kills: 0, deaths: 0, assists: 0, cs: 0 }
  private counts = { kills: 0, deaths: 0, assists: 0, cs: 0 }
  private size: number
  constructor(size: number) { this.size = size }

  add(a: Allowance): void {
    this.items.push(a)
    this.change(a, 1)
    if (this.items.length > this.size) this.change(this.items.shift()!, -1)
  }

  private change(a: Allowance, sign: 1 | -1): void {
    for (const s of STATS) {
      const v = a[s]
      if (v === null) continue
      this.sums[s] += sign * v
      this.counts[s] += sign
    }
  }

  get length(): number { return this.items.length }

  averages(): StatAverages {
    const avg = (s: StatKey) => (this.counts[s] ? this.sums[s] / this.counts[s] : null)
    return { kills: avg('kills'), deaths: avg('deaths'), assists: avg('assists'), cs: avg('cs') }
  }
}

type TeamState = { roles: Map<Role, Window>; recent: { gameId: string; league: string; intl: boolean; date: string }[] }

const getOrMake = <K, V>(map: Map<K, V>, key: K, make: () => V): V => {
  let v = map.get(key)
  if (v === undefined) { v = make(); map.set(key, v) }
  return v
}

export class TeamTracker {
  private teams = new Map<string, TeamState>()
  private leagues = new Map<string, Map<Role, Window>>()
  private overall = new Map<Role, Window>()

  add(a: Allowance): void {
    const team = getOrMake(this.teams, a.team, () => ({ roles: new Map(), recent: [] }))
    getOrMake(team.roles, a.role, () => new Window(TEAM_WINDOW)).add(a)
    // One entry per map (each map arrives once per role)
    if (!team.recent.some((g) => g.gameId === a.gameId)) {
      team.recent.push({ gameId: a.gameId, league: a.league, intl: a.isInternational, date: a.date })
      if (team.recent.length > TEAM_WINDOW) team.recent.shift()
    }
    if (!a.isInternational) {
      getOrMake(getOrMake(this.leagues, a.league, () => new Map()), a.role, () => new Window(LEAGUE_WINDOW)).add(a)
    }
    getOrMake(this.overall, a.role, () => new Window(OVERALL_WINDOW)).add(a)
  }

  /** Most-played non-international league in the team's recent maps (a tie goes to the newest). Null = only international maps. */
  homeLeague(name: string): string | null {
    const team = this.teams.get(name)
    if (!team) return null
    const counts = new Map<string, number>()
    for (const g of team.recent) if (!g.intl) counts.set(g.league, (counts.get(g.league) ?? 0) + 1)
    let best: string | null = null
    let bestCount = 0
    for (const g of [...team.recent].reverse()) { // newest first, so ties go to the newest league
      const c = counts.get(g.league) ?? 0
      if (!g.intl && c > bestCount) { best = g.league; bestCount = c }
    }
    return best
  }

  allowed(name: string, role: Role): RoleAllowed | undefined {
    const w = this.teams.get(name)?.roles.get(role)
    return w ? { ...w.averages(), maps: w.length } : undefined
  }

  leagueAverages(league: string | null, role: Role): StatAverages | undefined {
    const w = (league ? this.leagues.get(league) : undefined)?.get(role) ?? this.overall.get(role)
    return w?.averages()
  }

  /** The opponent factor for a player in `role` facing `team` (null when the team is unknown). */
  factor(team: string | null, role: Role, stat: StatKey, s: Settings = SETTINGS): OppFactor | null {
    if (!team) return null
    const league = this.homeLeague(team)
    const leagueAvg = (league ? this.leagues.get(league)?.get(role) : undefined)?.averages()
    return opponentFactor(team, this.allowed(team, role), leagueAvg ? league! : 'all leagues', leagueAvg ?? this.leagueAverages(null, role), stat, s)
  }

  /** Everything the Line Checker needs, as teams.json. Only teams with a map on or after `since` ("YYYY-MM-DD"). */
  snapshot(updatedAt: string, since: string): TeamsFile {
    const teams: TeamEntry[] = []
    for (const [name, state] of this.teams) {
      const lastDate = state.recent[state.recent.length - 1].date.slice(0, 10)
      if (lastDate < since) continue
      const roles: TeamEntry['roles'] = {}
      for (const role of ROLES) {
        const a = this.allowed(name, role)
        if (a) roles[role] = round(a)
      }
      teams.push({ name, league: this.homeLeague(name), lastDate, maps: state.recent.length, roles })
    }
    teams.sort((a, b) => (a.league ?? '~').localeCompare(b.league ?? '~') || a.name.localeCompare(b.name))
    const leagues: TeamsFile['leagues'] = {}
    for (const [league, roles] of this.leagues) {
      leagues[league] = {}
      for (const [role, w] of roles) leagues[league][role] = round(w.averages())
    }
    const overall: TeamsFile['overall'] = {}
    for (const [role, w] of this.overall) overall[role] = round(w.averages())
    return { updatedAt, window: TEAM_WINDOW, teams, leagues, overall }
  }
}

/** Two decimals is plenty and keeps the file small. */
function round<T extends StatAverages>(x: T): T {
  const out = { ...x }
  for (const s of STATS) out[s] = x[s] === null ? null : Math.round(x[s]! * 100) / 100
  return out
}

/** The opponent factor from a saved teams.json (the Line Checker page). Same rule as TeamTracker.factor. */
export function factorFromFile(file: TeamsFile, team: string, role: Role, stat: StatKey, s: Settings = SETTINGS): OppFactor | null {
  const entry = file.teams.find((t) => t.name === team)
  if (!entry) return null
  const leagueAvg = entry.league ? file.leagues[entry.league]?.[role] : undefined
  return opponentFactor(team, entry.roles[role], leagueAvg ? entry.league! : 'all leagues', leagueAvg ?? file.overall[role], stat, s)
}
