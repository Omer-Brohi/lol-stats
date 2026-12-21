import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { loadPlayer, loadTournamentIndex } from '../lib/data'
import GameChart from '../components/GameChart'
import ChampionSection from '../components/ChampionSection'
import H2HSection from '../components/H2HSection'
import CompareSection from '../components/CompareSection'
import ScopeSummary from '../components/ScopeSummary'
import LineChecker from '../components/LineChecker'
import StatCards, { seriesExtraCard, type ExtraCard } from '../components/StatCards'
import { RANGES, TABLE_PAGE, type Range, type StatKey } from '../lib/chart'
import { COUNT_BY, FORMAT_FILTERS, isSeriesMode, leftOutGames, makeBars, selectUnits, unitGames, type CountBy, type FormatFilter } from '../lib/series'
import { averages, kdaText } from '../lib/recent'
import { filterFormat } from '../lib/lineChecker'
import { SCOPES, filterScope, type Scope } from '../lib/scope'
import { DEFAULT_TAB, TABS, parseTab, type TabKey } from '../lib/tabs'
import type { Game, PlayerFile } from '../lib/types'

const ROLES: Record<string, string> = { top: 'Top', jng: 'Jungle', mid: 'Mid', bot: 'Bot', sup: 'Support' }

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))
const stat = (value: number | null) => (value === null ? '–' : String(value))

function KdaCells({ k, d, a }: { k: number | null; d: number | null; a: number | null }) {
  return <>{k === null || d === null || a === null ? '–' : `${k} / ${d} / ${a}`}</>
}

function GameRow({ game, tournamentName }: { game: Game; tournamentName: string }) {
  const opp = game.opponent
  return (
    <tr>
      <td>{game.date.slice(0, 10)}</td>
      <td>{game.tournamentKey ? <Link to={`/tournament/${encodeURIComponent(game.tournamentKey)}`}>{tournamentName}</Link> : '–'}</td>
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
  const [scope, setScope] = useState<Scope>('all') // Domestic / International / All
  const [stat, setStat] = useState<StatKey>('kills')
  const [visible, setVisible] = useState(TABLE_PAGE) // table rows showing; "Show more" adds a page
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseTab(searchParams.get('tab')) // the selected tab lives in the URL (?tab=h2h)
  // A tab is built the first time it's opened, then only hidden: its chart line, picked opponent and compare player survive tab switches
  const [opened, setOpened] = useState<Set<TabKey>>(() => new Set([tab]))
  if (!opened.has(tab)) setOpened(new Set(opened).add(tab))
  const goToTab = (key: TabKey) => {
    const next = new URLSearchParams(searchParams)
    if (key === DEFAULT_TAB) next.delete('tab')
    else next.set('tab', key)
    setSearchParams(next) // a normal history step, so the back button returns to the previous tab
  }

  // Tournament names for the games table (a missing list just shows the key instead)
  const [tournamentNames, setTournamentNames] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    loadTournamentIndex().then((list) => setTournamentNames(new Map(list.map((t) => [t.key, t.name])))).catch(() => {})
  }, [])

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
  const scopedGames = filterScope(player.games, scope) // everything below uses only these games
  const units = selectUnits(scopedGames, mode, format, range) // Last 5 / 10 / 20 / All of them (series or maps)
  const shown = unitGames(units) // every map in those units, newest first (table and cards)
  const wanted = range === 'all' ? units.length : range
  const avg = averages(shown)
  const latest = player.games[0]
  const bars = makeBars(units, mode, stat)
  const emptyText = seriesView || format !== 'all'
    ? 'No Bo3 / Bo5 games match these choices. Try "Per map" or "All formats".'
    : scope !== 'all'
      ? `No ${scope} games found for this player. Try "All".`
      : 'No games found for this player.'
  const extra: ExtraCard | undefined = seriesView ? seriesExtraCard(bars, mode, stat) : undefined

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
        <div>
          <span className="option-label">Games</span>
          <div className="toggle" role="group" aria-label="Domestic or international">
            {SCOPES.map((c) => (
              <button
                key={c.key}
                className={scope === c.key ? 'active' : ''}
                onClick={() => { setScope(c.key); setVisible(TABLE_PAGE) }}
              >
                {c.label}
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
        <p className="muted">{emptyText}</p>
      ) : (
        <StatCards avg={avg} extra={extra} />
      )}

      <div className="tabs" role="tablist" aria-label="Player sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            id={`tab-${t.key}`}
            role="tab"
            aria-selected={tab === t.key}
            aria-controls={`panel-${t.key}`}
            className={tab === t.key ? 'active' : ''}
            onClick={() => goToTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" hidden={tab !== 'overview'}>
        {opened.has('overview') && (
          <>
            <ScopeSummary games={player.games} />
            {shown.length === 0 ? <p className="muted">{emptyText}</p> : (
          <>
            <GameChart bars={bars} stat={stat} onStatChange={setStat} mode={mode} />
            <h2>Games</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Tournament</th><th>Series</th><th>Result</th><th>Champion</th><th>K / D / A</th><th>CS</th><th>Opponent team</th><th>Opposing laner</th></tr>
                </thead>
                <tbody>
                  {shown.slice(0, visible).map((g) => <GameRow key={g.gameId} game={g} tournamentName={tournamentNames.get(g.tournamentKey) ?? g.tournamentKey} />)}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Average{shown.length > 1 && ` (${shown.length})`}</td>
                    <td />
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
          </>
        )}
      </div>

      <div id="panel-champions" role="tabpanel" aria-labelledby="tab-champions" hidden={tab !== 'champions'}>
        {opened.has('champions') && (shown.length === 0 ? <p className="muted">{emptyText}</p> : (
          <ChampionSection
            games={shown}
            scope={`the ${shown.length} ${shown.length === 1 ? 'map' : 'maps'} shown${seriesView ? ` (every map of the ${units.length} series)` : ''}`}
          />
        ))}
      </div>

      <div id="panel-h2h" role="tabpanel" aria-labelledby="tab-h2h" hidden={tab !== 'h2h'}>
        {opened.has('h2h') && <H2HSection games={scopedGames} playerName={player.name.trim()} mode={mode} format={format} />}
      </div>

      <div id="panel-compare" role="tabpanel" aria-labelledby="tab-compare" hidden={tab !== 'compare'}>
        {opened.has('compare') && <CompareSection player={player} file={file} range={range} mode={mode} format={format} scope={scope} />}
      </div>

      <div id="panel-line" role="tabpanel" aria-labelledby="tab-line" hidden={tab !== 'line'}>
        {opened.has('line') && (
          <LineChecker
            games={filterFormat(scopedGames, format)}
            position={player.position}
            format={format}
            filterText={[scope !== 'all' && SCOPES.find((c) => c.key === scope)!.label, format !== 'all' && `${format} only`].filter(Boolean).join(', ')}
          />
        )}
      </div>
    </section>
  )
}
