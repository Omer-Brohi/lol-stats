import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { loadPlayer } from '../lib/data'
import GameChart from '../components/GameChart'
import ChampionSection from '../components/ChampionSection'
import H2HSection from '../components/H2HSection'
import StatCards, { type ExtraCard } from '../components/StatCards'
import { RANGES, TABLE_PAGE, type Range, type StatKey } from '../lib/chart'
import { COUNT_BY, FORMAT_FILTERS, barAverage, countText, isSeriesMode, leftOutGames, makeBars, selectUnits, unitGames, type CountBy, type FormatFilter } from '../lib/series'
import { averages, kdaText } from '../lib/recent'
import type { Game, PlayerFile } from '../lib/types'

const ROLES: Record<string, string> = { top: 'Top', jng: 'Jungle', mid: 'Mid', bot: 'Bot', sup: 'Support' }

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))
const stat = (value: number | null) => (value === null ? '–' : String(value))

function KdaCells({ k, d, a }: { k: number | null; d: number | null; a: number | null }) {
  return <>{k === null || d === null || a === null ? '–' : `${k} / ${d} / ${a}`}</>
}

function GameRow({ game }: { game: Game }) {
  const opp = game.opponent
  return (
    <tr>
      <td>{game.date.slice(0, 10)}</td>
      <td>{game.series?.format ? `${game.series.format} · map ${game.series.map}` : '–'}</td>
      <td className={game.result === 1 ? 'win' : game.result === 0 ? 'loss' : ''}>
        {game.result === 1 ? 'W' : game.result === 0 ? 'L' : '–'}
      </td>
      <td>{game.champion || '–'}</td>
      <td><KdaCells k={game.kills} d={game.deaths} a={game.assists} /></td>
      <td>{stat(game.cs)}</td>
      <td>{game.opponentTeam ?? '–'}</td>
      <td>
        {opp?.name ? (
          <>
            {opp.name} <span className="muted">({opp.champion ?? '?'}, <KdaCells k={opp.kills} d={opp.deaths} a={opp.assists} />)</span>
          </>
        ) : (
          <span className="muted">no opposing laner</span>
        )}
      </td>
    </tr>
  )
}

// Keyed by file, so moving to another player starts with fresh "loading" state
export default function PlayerPage() {
  const { file = '' } = useParams()
  return <PlayerView key={file} file={file} />
}

function PlayerView({ file }: { file: string }) {
  const [player, setPlayer] = useState<PlayerFile | null | undefined>(undefined) // undefined = loading, null = not found
  const [error, setError] = useState<string | null>(null)
  const [range, setRange] = useState<Range>(10)
  const [mode, setMode] = useState<CountBy>('auto') // what one bar counts: a map, or a series
  const [format, setFormat] = useState<FormatFilter>('all')
  const [stat, setStat] = useState<StatKey>('kills')
  const [visible, setVisible] = useState(TABLE_PAGE) // table rows showing; "Show more" adds a page

  useEffect(() => {
    loadPlayer(file).then(setPlayer).catch((e: Error) => setError(e.message))
  }, [file])

  if (error) return <p className="error">Couldn't load this player: {error}</p>
  if (player === undefined) return <p className="muted">Loading…</p>
  if (player === null) {
    return <p>Player not found. <Link to="/">Search again</Link></p>
  }

  const seriesView = isSeriesMode(mode)
  const unitName = seriesView ? 'series' : 'map'
  const units = selectUnits(player.games, mode, format, range) // Last 5 / 10 / 20 / All of them (series or maps)
  const shown = unitGames(units) // every map in those units, newest first (table and cards)
  const wanted = range === 'all' ? units.length : range
  const avg = averages(shown)
  const latest = player.games[0]
  const bars = makeBars(units, mode, stat)
  // Series view only: the average total per series for the stat picked in the chart's dropdown
  const statName = stat === 'cs' ? 'CS' : stat
  const seriesAvg = barAverage(bars)
  const extra: ExtraCard | undefined = seriesView
    ? {
        label: mode === 'auto' ? `Avg ${statName} per series` : `Avg ${statName}, ${countText(mode)}`,
        value: num(seriesAvg.avg),
        sub: `${mode === 'auto' ? 'Bo3: maps 1+2, Bo5: maps 1-3 · ' : ''}${seriesAvg.counted} series counted${seriesAvg.left ? `, ${seriesAvg.left} left out` : ''}`,
      }
    : undefined

  return (
    <section>
      <Link to="/" className="back">← Search</Link>
      <h1>{player.name.trim()}</h1>
      <p className="muted">
        {player.team} · {ROLES[player.position] ?? player.position}
        {latest && ` · ${latest.league}`} · {player.games.length} games on record
      </p>

      <div className="options">
        <div>
          <span className="option-label">Show</span>
          <div className="toggle" role="group" aria-label="Number of games or series">
            {RANGES.map((r) => (
              <button
                key={r}
                className={range === r ? 'active' : ''}
                onClick={() => { setRange(r); setVisible(TABLE_PAGE) }}
              >
                {r === 'all' ? 'All' : `Last ${r}`}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="option-label">Count by</span>
          <div className="toggle" role="group" aria-label="Count by">
            {COUNT_BY.map((c) => (
              <button
                key={c.key}
                className={mode === c.key ? 'active' : ''}
                onClick={() => { setMode(c.key); setVisible(TABLE_PAGE) }}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="option-label">Format</span>
          <div className="toggle" role="group" aria-label="Series format">
            {FORMAT_FILTERS.map((f) => (
              <button
                key={f.key}
                className={format === f.key ? 'active' : ''}
                onClick={() => { setFormat(f.key); setVisible(TABLE_PAGE) }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {seriesView && (
        <p className="muted small">
          Series view: each bar is one Bo3 / Bo5 series, with the stat added up over the maps chosen
          {mode === 'auto' && ' (Bo3: maps 1+2, Bo5: maps 1-3)'}. "Last {range === 'all' ? 'N' : range}" counts series, not maps.{' '}
          {leftOutGames(player.games)} of this player's maps are left out because they were Bo1 (or the series format is unclear).
          The table lists every map of the series shown.
        </p>
      )}
      {units.length < wanted && units.length > 0 && (
        <p className="note">Only {units.length} {unitName === 'series' ? 'series' : units.length === 1 ? 'game' : 'games'} on record{format !== 'all' ? ` for ${format}` : ''}, so these numbers are a small sample.</p>
      )}
      {avg.gamesWithKda < shown.length && (
        <p className="note">{shown.length - avg.gamesWithKda} of these games have partial data (no K/D/A), so they're left out of the averages.</p>
      )}

      {shown.length === 0 ? (
        <p className="muted">
          {seriesView || format !== 'all'
            ? 'No Bo3 / Bo5 games match these choices. Try "Per map" or "All formats".'
            : 'No games found for this player.'}
        </p>
      ) : (
        <>
        <StatCards avg={avg} extra={extra} />
        <GameChart bars={bars} stat={stat} onStatChange={setStat} mode={mode} />
        <ChampionSection
          games={shown}
          scope={`the ${shown.length} ${shown.length === 1 ? 'map' : 'maps'} shown${seriesView ? ` (every map of the ${units.length} ${units.length === 1 ? 'series' : 'series'})` : ''}`}
        />
        <h2>Games</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Series</th><th>Result</th><th>Champion</th><th>K / D / A</th><th>CS</th><th>Opponent team</th><th>Opposing laner</th></tr>
            </thead>
            <tbody>
              {shown.slice(0, visible).map((g) => <GameRow key={g.gameId} game={g} />)}
            </tbody>
            <tfoot>
              <tr>
                <td>Average{shown.length > 1 && ` (${shown.length})`}</td>
                <td />
                <td>{avg.wins}–{avg.losses}</td>
                <td />
                <td>{num(avg.kills)} / {num(avg.deaths)} / {num(avg.assists)} <span className="muted">(KDA {kdaText(avg.kda)})</span></td>
                <td>{num(avg.cs, 0)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
        {visible < shown.length && (
          <button className="more" onClick={() => setVisible(visible + TABLE_PAGE)}>
            Show more ({Math.min(TABLE_PAGE, shown.length - visible)} of {shown.length - visible} remaining)
          </button>
        )}
        <p className="muted small">Showing {Math.min(visible, shown.length)} of {shown.length} games.</p>
        </>
      )}

      <H2HSection games={player.games} playerName={player.name.trim()} mode={mode} format={format} />
    </section>
  )
}
