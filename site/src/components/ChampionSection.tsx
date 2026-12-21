import { useState } from 'react'
import { kdaText } from '../lib/recent'
import { CHAMPION_SORTS, MIN_GAMES_OPTIONS, championStats, filterMinGames, sortChampions, topChampions, type ChampionRow, type ChampionSort } from '../lib/stats'
import type { Game } from '../lib/types'

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))
const pct = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)

function TopCard({ label, row, detail }: { label: string; row: ChampionRow | null; detail: (r: ChampionRow) => string }) {
  return (
    <div className="card">
      <div className="card-label">{label}</div>
      <div className="card-value">{row ? row.champion : '–'}</div>
      <div className="card-sub">{row ? detail(row) : 'Not enough games'}</div>
    </div>
  )
}

/** The three headline cards (most played, best win rate, best KDA) for a list of games. Also used by the compare view. */
export function TopChampionCards({ games }: { games: Game[] }) {
  const rows = championStats(games)
  const top = topChampions(rows)
  const gamesText = (r: ChampionRow) => `${r.games} ${r.games === 1 ? 'game' : 'games'}`
  return (
    <div className="cards">
      <TopCard label="Most played" row={top.mostPlayed} detail={(r) => `${gamesText(r)} · ${pct(r.winRate)} win rate`} />
      <TopCard label="Best win rate" row={top.bestWinRate} detail={(r) => `${pct(r.winRate)} in ${gamesText(r)} (min. ${top.minGames})`} />
      <TopCard label="Best KDA" row={top.bestKda} detail={(r) => `${kdaText(r.kda)} in ${gamesText(r)} (min. ${top.minGames})`} />
    </div>
  )
}

/** "Top champions" cards and a sortable table, for the games the player page is currently showing. */
export default function ChampionSection({ games, scope }: { games: Game[]; scope: string }) {
  const [sortBy, setSortBy] = useState<ChampionSort>('games')
  const [minGames, setMinGames] = useState(3)
  const rows = championStats(games)
  if (rows.length === 0) return null
  const sorted = sortChampions(filterMinGames(rows, minGames), sortBy)

  return (
    <div className="champions">
      <h2>Champions</h2>
      <p className="muted small">Based on {scope}. It follows the Show / Count by / Format / Games choices above.</p>
      <TopChampionCards games={games} />

      <div className="options">
        <div>
          <span className="option-label">Sort by</span>
          <div className="toggle" role="group" aria-label="Sort champions by">
            {CHAMPION_SORTS.map((s) => (
              <button key={s.key} className={sortBy === s.key ? 'active' : ''} onClick={() => setSortBy(s.key)}>{s.label}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="option-label">Min games</span>
          <div className="toggle" role="group" aria-label="Minimum games per champion">
            {MIN_GAMES_OPTIONS.map((n) => (
              <button key={n} className={minGames === n ? 'active' : ''} onClick={() => setMinGames(n)}>{n}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Champion</th><th>Games</th><th>Win rate</th><th>Avg K / D / A</th><th>KDA</th><th>Avg CS</th></tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.champion}>
                <td>{r.champion}</td>
                <td>{r.games}</td>
                <td>{pct(r.winRate)} <span className="muted">({r.wins}–{r.losses})</span></td>
                <td>{num(r.kills)} / {num(r.deaths)} / {num(r.assists)}</td>
                <td>{kdaText(r.kda)}</td>
                <td>{num(r.cs, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length === 0 && <p className="muted">No champion has {minGames}+ games here. Try a lower "Min games".</p>}
      {rows.length > sorted.length && <p className="muted small">{rows.length - sorted.length} champion{rows.length - sorted.length === 1 ? '' : 's'} hidden (under {minGames} games).</p>}
      {minGames < 3 && <p className="muted small">Champions with few games are a small sample, so read their numbers carefully.</p>}
    </div>
  )
}
