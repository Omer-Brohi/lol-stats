import { kdaText, type Averages } from '../lib/recent'
import { barAverage, countText, type Bar, type CountBy } from '../lib/series'
import type { StatKey } from '../lib/chart'

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))

export type ExtraCard = { label: string; value: string; sub: string }

/** Three summary cards for the selected games, plus an optional fourth (series view: average total per series). */
export default function StatCards({ avg, extra }: { avg: Averages; extra?: ExtraCard }) {
  return (
    <div className="cards">
      <div className="card">
        <div className="card-label">Average K / D / A</div>
        <div className="card-value">{num(avg.kills)} / {num(avg.deaths)} / {num(avg.assists)}</div>
      </div>
      <div className="card">
        <div className="card-label">KDA</div>
        <div className="card-value">{kdaText(avg.kda)}</div>
        <div className="card-sub">(kills + assists) ÷ deaths</div>
      </div>
      <div className="card">
        <div className="card-label">Win rate</div>
        <div className="card-value">{avg.winRate === null ? '–' : `${Math.round(avg.winRate * 100)}%`}</div>
        <div className="card-sub">{avg.wins} W – {avg.losses} L</div>
      </div>
      {extra && (
        <div className="card">
          <div className="card-label">{extra.label}</div>
          <div className="card-value">{extra.value}</div>
          <div className="card-sub">{extra.sub}</div>
        </div>
      )}
    </div>
  )
}

/** Series view only: the fourth card, the average total per series for the chosen stat. */
export function seriesExtraCard(bars: Bar[], mode: CountBy, stat: StatKey): ExtraCard {
  const name = stat === 'cs' ? 'CS' : stat
  const a = barAverage(bars)
  return {
    label: mode === 'auto' ? `Avg ${name} per series` : `Avg ${name}, ${countText(mode)}`,
    value: num(a.avg),
    sub: `${mode === 'auto' ? 'Bo3: maps 1+2, Bo5: maps 1-3 · ' : ''}${a.counted} series counted${a.left ? `, ${a.left} left out` : ''}`,
  }
}
