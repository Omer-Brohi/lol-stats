import { kdaText, type Averages } from '../lib/recent'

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
