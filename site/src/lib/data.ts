import type { BacktestFile, IndexPlayer, Meta, PlayerFile, TeamsFile, TournamentFile, TournamentSummary } from './types'

// BASE_URL is `base` from vite.config.ts: "/lol-stats/", on this Mac and on GitHub Pages
const base = import.meta.env.BASE_URL

/** Returns null when the file doesn't exist. */
async function getJson<T>(path: string): Promise<T | null> {
  const response = await fetch(`${base}data/${path}`)
  // Vite's dev server answers a missing file with index.html and status 200, so check the type too
  const isJson = (response.headers.get('content-type') ?? '').includes('json')
  if (response.status === 404 || (response.ok && !isJson)) return null
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`)
  return (await response.json()) as T
}

export const loadIndex = async () => (await getJson<IndexPlayer[]>('players/index.json')) ?? []
export const loadMeta = () => getJson<Meta>('meta.json')
export const loadPlayer = (file: string) => getJson<PlayerFile>(`players/${encodeURIComponent(file)}.json`)
export const loadTournamentIndex = async () => (await getJson<TournamentSummary[]>('tournaments/index.json')) ?? []
export const loadTournament = (key: string) => getJson<TournamentFile>(`tournaments/${encodeURIComponent(key)}.json`)
// Built by `npm run model`; null when it hasn't been run yet
export const loadTeams = () => getJson<TeamsFile>('teams.json')
export const loadBacktest = () => getJson<BacktestFile>('backtest.json')
