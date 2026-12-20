import { useState } from 'react'
import GameChart from './GameChart'
import { kdaText } from '../lib/recent'
import { h2hSummary, listOpponents } from '../lib/h2h'
import { isSeriesMode, makeBars, type CountBy, type FormatFilter } from '../lib/series'
import type { StatKey } from '../lib/chart'
import type { Game } from '../lib/types'

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))
const kda = (k: number | null, d: number | null, a: number | null) => (k === null || d === null || a === null ? '–' : `${k} / ${d} / ${a}`)

type Props = {
  games: Game[] // all of the player's games, newest first
  playerName: string
  mode: CountBy
  format: FormatFilter
}

/** Pick an opposing laner and see every meeting: summary, bar chart with an over/under line, and a game-by-game table.
 *  Count by and Format come from the page's own choices, so series view works here too. */
export default function H2HSection({ games, playerName, mode, format }: Props) {
  const [opponent, setOpponent] = useState('') // opponent key; '' = none picked yet
  const [stat, setStat] = useState<StatKey>('kills')
  const opponents = listOpponents(games)
  if (opponents.length === 0) {
    return (
      <div className="h2h">
        <h2>Head-to-head</h2>
        <p className="muted">No opposing laner on record for this player's games, so there's nothing to compare.</p>
      </div>
    )
  }

  const picked = opponents.find((o) => o.key === opponent) ?? null
  const seriesView = isSeriesMode(mode)
  const s = picked ? h2hSummary(games, picked.key, mode, format) : null
  const unit = seriesView ? 'series' : 'meetings'
  const decided = s ? s.won + s.lost : 0
  const oppName = picked?.name ?? ''

  return (
    <div className="h2h">
      <h2>Head-to-head</h2>
      <p className="muted small">
        Pick an opposing player in the same role. Count by and Format above apply here; the Show choice doesn't, so you always see every meeting.
      </p>
      <label className="h2h-pick">
        <span className="option-label">Opponent</span>
        <select value={opponent} onChange={(e) => setOpponent(e.target.value)}>
          <option value="">Choose an opponent… ({opponents.length} faced)</option>
          {opponents.map((o) => (
            <option key={o.key} value={o.key}>
              {o.name}{o.team ? ` (${o.team})` : ''} · {o.games} {o.games === 1 ? 'game' : 'games'}, {o.wins}–{o.losses}
            </option>
          ))}
        </select>
      </label>

      {picked && s && s.meetings === 0 && (
        <p className="muted">
          No {seriesView ? 'Bo3 / Bo5 series' : 'maps'} against {oppName} match these choices
          {seriesView ? ' (series view leaves out Bo1 and unclear formats)' : ''}. Try "Per map" or "All formats".
        </p>
      )}

      {picked && s && s.meetings > 0 && (
        <>
          <p className="h2h-headline">
            <strong>{decided === 0 ? `${s.meetings} ${s.meetings === 1 ? 'meeting' : unit}, no results recorded` : `Won ${s.won} of ${decided} ${seriesView ? 'series' : decided === 1 ? 'meeting' : 'meetings'}`}</strong>
            {' '}against {oppName}
            {s.meetings < 5 && <span className="muted"> · only {s.meetings}, so a small sample</span>}
          </p>

          <div className="cards">
            <div className="card">
              <div className="card-label">{playerName} · avg K / D / A</div>
              <div className="card-value">{num(s.player.kills)} / {num(s.player.deaths)} / {num(s.player.assists)}</div>
              <div className="card-sub">KDA {kdaText(s.player.kda)} · CS {num(s.player.cs, 0)}</div>
            </div>
            <div className="card">
              <div className="card-label">{oppName} · avg K / D / A</div>
              <div className="card-value">{num(s.opponent.kills)} / {num(s.opponent.deaths)} / {num(s.opponent.assists)}</div>
              <div className="card-sub">KDA {kdaText(s.opponent.kda)} · CS {num(s.opponent.cs, 0)}</div>
            </div>
            <div className="card">
              <div className="card-label">Maps</div>
              <div className="card-value">{s.player.wins}–{s.player.losses}</div>
              <div className="card-sub">
                {seriesView ? `${s.maps.length} maps in ${s.meetings} series (averages cover every map)` : `${s.maps.length} maps played`}
              </div>
            </div>
          </div>
          {s.player.gamesWithKda < s.maps.length && (
            <p className="note">{s.maps.length - s.player.gamesWithKda} of these maps have partial data (no K/D/A), so they're left out of the averages.</p>
          )}

          <GameChart bars={makeBars(s.units, mode, stat)} stat={stat} onStatChange={setStat} mode={mode} />
          {seriesView && (
            <p className="muted small">In series view a grey "no map N" bar means the series was shorter, or {playerName} didn't face {oppName} in that map (a substitute played).</p>
          )}

          <h3>Every meeting</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th><th>Series</th><th>{playerName}</th><th>K / D / A</th><th>CS</th>
                  <th>{oppName}</th><th>K / D / A</th><th>CS</th><th>Winner</th>
                </tr>
              </thead>
              <tbody>
                {s.maps.map((g) => {
                  const o = g.opponent!
                  return (
                    <tr key={g.gameId}>
                      <td>{g.date.slice(0, 10)}</td>
                      <td>{g.series?.format ? `${g.series.format} · map ${g.series.map}` : 'Bo1 / unclear'}</td>
                      <td>{g.champion || '–'}</td>
                      <td>{kda(g.kills, g.deaths, g.assists)}</td>
                      <td>{g.cs ?? '–'}</td>
                      <td>{o.champion ?? '–'}</td>
                      <td>{kda(o.kills, o.deaths, o.assists)}</td>
                      <td>{o.cs ?? '–'}</td>
                      <td className={g.result === 1 ? 'win' : g.result === 0 ? 'loss' : ''}>
                        {g.result === 1 ? playerName : g.result === 0 ? oppName : '–'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
