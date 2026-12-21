import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { loadTournament } from '../lib/data'
import { kdaText } from '../lib/recent'
import { COUNT_BY, countText, isSeriesMode, type CountBy } from '../lib/series'
import { ROLE_FILTERS, dateRange, leaderboard, sortLeaderboard, type LeaderSort, type Role } from '../lib/tournaments'
import type { TournamentFile } from '../lib/types'

const MIN_GAMES_OPTIONS = [1, 3, 5, 10]
const COLUMNS: { key: LeaderSort; label: string }[] = [
  { key: 'games', label: 'Games' },
  { key: 'winRate', label: 'Win rate' },
  { key: 'kills', label: 'Kills' },
  { key: 'deaths', label: 'Deaths' },
  { key: 'assists', label: 'Assists' },
  { key: 'kda', label: 'KDA' },
  { key: 'cs', label: 'CS' },
]
const ROLE_NAMES: Record<string, string> = { top: 'Top', jng: 'Jungle', mid: 'Mid', bot: 'Bot', sup: 'Support' }

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))
const pct = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)

// Keyed by tournament, so moving to another one starts with fresh "loading" state
export default function TournamentPage() {
  const { key = '' } = useParams()
  return <TournamentView key={key} tournamentKey={key} />
}

function TournamentView({ tournamentKey }: { tournamentKey: string }) {
  const [data, setData] = useState<TournamentFile | null | undefined>(undefined) // undefined = loading, null = not found
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<CountBy>('map')
  const [role, setRole] = useState<Role>('all')
  const [minGames, setMinGames] = useState(3)
  const [sortBy, setSortBy] = useState<LeaderSort>('kda')
  const [direction, setDirection] = useState<'desc' | 'asc'>('desc')

  useEffect(() => {
    loadTournament(tournamentKey).then(setData).catch((e: Error) => setError(e.message))
  }, [tournamentKey])

  const everyone = useMemo(() => (data ? leaderboard(data.players, mode, role, 1) : []), [data, mode, role])
  const rows = useMemo(() => sortLeaderboard(everyone.filter((r) => r.games >= minGames), sortBy, direction), [everyone, minGames, sortBy, direction])

  if (error) return <p className="error">Couldn't load this tournament: {error}</p>
  if (data === undefined) return <p className="muted">Loading…</p>
  if (data === null) return <p>Tournament not found. <Link to="/tournaments">See all tournaments</Link></p>

  const unit = isSeriesMode(mode) ? 'series' : 'maps'
  const clickHeader = (col: LeaderSort) => {
    if (col === sortBy) setDirection(direction === 'desc' ? 'asc' : 'desc')
    else { setSortBy(col); setDirection('desc') }
  }

  return (
    <section>
      <Link to="/tournaments" className="back">← Tournaments</Link>
      <h1>{data.name} {data.isInternational && <span className="badge">International</span>}</h1>
      <p className="muted">{dateRange(data)} · {data.teams} teams · {data.games} maps played</p>

      <h2>Teams</h2>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Team</th><th>Series</th><th>Maps</th></tr></thead>
          <tbody>
            {data.teamRecords.map((t) => (
              <tr key={t.name}>
                <td>{t.name}</td>
                <td>{t.seriesWins}–{t.seriesLosses}</td>
                <td>{t.mapWins}–{t.mapLosses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Series records only count series whose format is clear (Bo1, Bo3, Bo5), so they can add up to less than the maps.</p>

      <h2>Player leaderboard</h2>
      <div className="options">
        <div>
          <span className="option-label">Averages per</span>
          <div className="toggle" role="group" aria-label="Count by">
            {COUNT_BY.map((c) => (
              <button key={c.key} className={mode === c.key ? 'active' : ''} onClick={() => setMode(c.key)}>
                {c.key === 'map' ? 'Per map' : c.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="option-label">Role</span>
          <div className="toggle" role="group" aria-label="Role">
            {ROLE_FILTERS.map((r) => (
              <button key={r.key} className={role === r.key ? 'active' : ''} onClick={() => setRole(r.key)}>{r.label}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="option-label">Min games</span>
          <div className="toggle" role="group" aria-label="Minimum games">
            {MIN_GAMES_OPTIONS.map((n) => (
              <button key={n} className={minGames === n ? 'active' : ''} onClick={() => setMinGames(n)}>{n}</button>
            ))}
          </div>
        </div>
      </div>
      <p className="muted small">
        {isSeriesMode(mode)
          ? `Series view (${countText(mode)}): each Bo3 / Bo5 series counts once, with kills, deaths, assists and CS added up over those maps. "Games" means series. Bo1 and unclear-format series are left out.`
          : 'Per map: every map counts once. Click a column to sort by it; click again to flip the order.'}
      </p>

      {rows.length === 0 ? (
        <p className="muted">
          {everyone.length === 0
            ? 'No players match these choices.'
            : `No player has ${minGames}+ ${unit} here. Try a lower "Min games".`}
        </p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Player</th><th>Team</th><th>Role</th>
                {COLUMNS.map((c) => (
                  <th key={c.key} aria-sort={sortBy === c.key ? (direction === 'desc' ? 'descending' : 'ascending') : 'none'}>
                    <button className="th-sort" onClick={() => clickHeader(c.key)}>
                      {c.label}{sortBy === c.key && (direction === 'desc' ? ' ↓' : ' ↑')}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.player.file}>
                  <td className="muted">{i + 1}</td>
                  <td><Link to={`/player/${encodeURIComponent(r.player.file)}`}>{r.player.name.trim()}</Link></td>
                  <td>{r.player.team}</td>
                  <td>{ROLE_NAMES[r.player.position] ?? r.player.position}</td>
                  <td>{r.games}</td>
                  <td>{pct(r.winRate)} <span className="muted">({r.wins}–{r.losses})</span></td>
                  <td>{num(r.kills)}</td>
                  <td>{num(r.deaths)}</td>
                  <td>{num(r.assists)}</td>
                  <td>{kdaText(r.kda)}</td>
                  <td>{num(r.cs, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {everyone.length > rows.length && rows.length > 0 && (
        <p className="muted small">{everyone.length - rows.length} player{everyone.length - rows.length === 1 ? '' : 's'} hidden (under {minGames} {unit}).</p>
      )}
    </section>
  )
}
