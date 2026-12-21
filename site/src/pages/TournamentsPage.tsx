import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadTournamentIndex } from '../lib/data'
import { TYPE_FILTERS, dateRange, filterTournaments, groupTournaments, type TypeFilter } from '../lib/tournaments'
import type { TournamentSummary } from '../lib/types'

export default function TournamentsPage() {
  const [list, setList] = useState<TournamentSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [type, setType] = useState<TypeFilter>('all')
  const [year, setYear] = useState<number | 'all'>('all')
  const [league, setLeague] = useState('all')

  useEffect(() => {
    loadTournamentIndex().then(setList).catch((e: Error) => setError(e.message))
  }, [])

  const years = useMemo(() => [...new Set((list ?? []).map((t) => t.year))].sort((a, b) => b - a), [list])
  // The league dropdown only offers leagues that fit the Type and Year choices
  const leagues = useMemo(
    () => [...new Set(filterTournaments(list ?? [], { type, year, league: 'all' }).map((t) => t.league))].sort((a, b) => a.localeCompare(b)),
    [list, type, year],
  )
  const groups = useMemo(() => groupTournaments(filterTournaments(list ?? [], { type, year, league })), [list, type, year, league])

  if (error) return <p className="error">Couldn't load the tournaments: {error}</p>
  if (list === null) return <p className="muted">Loading tournaments…</p>
  if (list.length === 0) return <p className="error">No tournament data found. Run <code>python pipeline/run.py</code> first.</p>

  return (
    <section>
      <h1>Tournaments</h1>
      <p className="muted">Newest first. International events (Worlds, MSI…) are listed first in each year and marked.</p>

      <div className="options">
        <div>
          <span className="option-label">Type</span>
          <div className="toggle" role="group" aria-label="Domestic or international">
            {TYPE_FILTERS.map((f) => (
              <button key={f.key} className={type === f.key ? 'active' : ''} onClick={() => { setType(f.key); setLeague('all') }}>{f.label}</button>
            ))}
          </div>
        </div>
        <div>
          <label className="option-label" htmlFor="t-year">Year</label>
          <select id="t-year" className="pick" value={year} onChange={(e) => { setYear(e.target.value === 'all' ? 'all' : Number(e.target.value)); setLeague('all') }}>
            <option value="all">All years</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="option-label" htmlFor="t-league">League</label>
          <select id="t-league" className="pick" value={league} onChange={(e) => setLeague(e.target.value)}>
            <option value="all">All leagues</option>
            {leagues.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      </div>

      {groups.length === 0 && <p className="muted">No tournaments match these choices.</p>}
      {groups.map((y) => (
        <div key={y.year}>
          <h2>{y.year}</h2>
          {y.groups.map((g) => (
            <div key={g.league} className="t-group">
              <h3>
                {g.league} {g.isInternational && <span className="badge">International</span>}
              </h3>
              <ul className="t-list">
                {g.items.map((t) => (
                  <li key={t.key}>
                    <Link to={`/tournament/${encodeURIComponent(t.key)}`}>{t.name}</Link>
                    <span className="muted"> {dateRange(t)} · {t.teams} teams · {t.games} maps</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </section>
  )
}
