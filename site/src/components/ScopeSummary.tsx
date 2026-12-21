import { useMemo } from 'react'
import { kdaText, type Averages } from '../lib/recent'
import { internationalWarning, scopeSummary } from '../lib/scope'
import type { Game } from '../lib/types'

const num = (value: number | null) => (value === null ? '–' : value.toFixed(1))

function Column({ title, avg }: { title: string; avg: Averages }) {
  return (
    <div className="card">
      <div className="card-label">{title}</div>
      <dl className="scope-rows">
        <dt>Games</dt><dd>{avg.games}</dd>
        <dt>Win rate</dt><dd>{avg.winRate === null ? '–' : `${Math.round(avg.winRate * 100)}% (${avg.wins}–${avg.losses})`}</dd>
        <dt>K / D / A</dt><dd>{num(avg.kills)} / {num(avg.deaths)} / {num(avg.assists)}</dd>
        <dt>KDA</dt><dd>{kdaText(avg.kda)}</dd>
      </dl>
    </div>
  )
}

/** Domestic vs international averages side by side. Uses every map on record, so the Domestic / International filter doesn't change it. */
export default function ScopeSummary({ games }: { games: Game[] }) {
  const s = useMemo(() => scopeSummary(games), [games])
  const warning = internationalWarning(s.international.games)
  return (
    <div>
      <h2>Domestic vs international</h2>
      <div className="cards scope-cards">
        <Column title="Domestic" avg={s.domestic} />
        <Column title="International" avg={s.international} />
      </div>
      {warning && <p className="note">{warning}</p>}
      <p className="muted small">Counts every map on record (per map), whatever Show, Count by, Format and Domestic / International are set to.</p>
    </div>
  )
}
