import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadIndex } from '../lib/data'
import { searchPlayers } from '../lib/recent'
import type { IndexPlayer } from '../lib/types'

export default function HomePage() {
  const [players, setPlayers] = useState<IndexPlayer[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    loadIndex().then(setPlayers).catch((e: Error) => setError(e.message))
  }, [])

  const results = useMemo(() => searchPlayers(players ?? [], query), [players, query])

  return (
    <section>
      <h1>Pro player stats</h1>
      <p className="muted">Search a player or a team to see their recent games.</p>
      <input
        className="search"
        type="search"
        placeholder="Try Faker, Chovy or T1…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
        aria-label="Search players"
      />
      {error && <p className="error">Couldn't load the player list: {error}</p>}
      {!error && players === null && <p className="muted">Loading players…</p>}
      {players !== null && players.length === 0 && (
        <p className="error">No player data found. Run <code>python pipeline/run.py</code> first.</p>
      )}
      {query.trim() !== '' && players !== null && results.length === 0 && <p className="muted">No players match “{query.trim()}”.</p>}
      <ul className="results">
        {results.map((p) => (
          <li key={p.file}>
            <Link to={`/player/${encodeURIComponent(p.file)}`}>
              <strong>{p.name.trim()}</strong>
              <span className="muted"> {p.team} · {p.position} · {p.league}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
