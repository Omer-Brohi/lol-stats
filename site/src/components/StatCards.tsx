import { kdaText, type Averages } from '../lib/recent'

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))

/** Three summary cards for the selected games: average K/D/A, KDA ratio, win rate. */
export default function StatCards({ avg }: { avg: Averages }) {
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
    </div>
  )
}
