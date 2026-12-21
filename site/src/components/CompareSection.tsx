import { useEffect, useMemo, useState } from 'react'
import CompareChart from './CompareChart'
import { TopChampionCards } from './ChampionSection'
import StatCards, { seriesExtraCard } from './StatCards'
import { loadIndex, loadPlayer } from '../lib/data'
import { isSamePlayer, roleWarning, sampleWarning } from '../lib/compare'
import { averages, searchPlayers } from '../lib/recent'
import { isSeriesMode, makeBars, selectUnits, unitGames, type CountBy, type FormatFilter } from '../lib/series'
import { filterScope, type Scope } from '../lib/scope'
import type { Range, StatKey } from '../lib/chart'
import type { IndexPlayer, PlayerFile } from '../lib/types'

type Props = { player: PlayerFile; file: string; range: Range; mode: CountBy; format: FormatFilter; scope: Scope }

type Other = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; player: PlayerFile }

/** What one player looks like under the page's Show / Count by / Format choices. */
function view(p: PlayerFile, range: Range, mode: CountBy, format: FormatFilter, scope: Scope, stat: StatKey) {
  const units = selectUnits(filterScope(p.games, scope), mode, format, range)
  const shown = unitGames(units)
  const bars = makeBars(units, mode, stat)
  return { units, shown, bars, avg: averages(shown) }
}

/** "Compare with": search for a second player, then show both side by side using the page's Show / Count by / Format choices. */
export default function CompareSection({ player, file, range, mode, format, scope }: Props) {
  const [index, setIndex] = useState<IndexPlayer[] | null>(null)
  const [query, setQuery] = useState('')
  const [pickedFile, setPickedFile] = useState<string | null>(null)
  const [other, setOther] = useState<Other | null>(null)
  const [sameNote, setSameNote] = useState(false)
  const [stat, setStat] = useState<StatKey>('kills')

  useEffect(() => { loadIndex().then(setIndex).catch(() => setIndex([])) }, [])

  useEffect(() => {
    if (!pickedFile) return
    let cancelled = false
    loadPlayer(pickedFile)
      .then((p) => { if (!cancelled) setOther(p ? { status: 'ready', player: p } : { status: 'error', message: 'Player not found.' }) })
      .catch((e: Error) => { if (!cancelled) setOther({ status: 'error', message: e.message }) })
    return () => { cancelled = true }
  }, [pickedFile])

  const results = useMemo(() => searchPlayers(index ?? [], query), [index, query])

  const pick = (p: IndexPlayer) => {
    setQuery('')
    if (isSamePlayer(p.file, file)) { // comparing someone with themselves tells you nothing
      setSameNote(true)
      return
    }
    setSameNote(false)
    setOther({ status: 'loading' })
    setPickedFile(p.file)
  }
  const clear = () => { setPickedFile(null); setOther(null); setSameNote(false) }

  const nameA = player.name.trim()
  const ready = other?.status === 'ready' ? other.player : null
  // The same person under another id (e.g. a name change) is still the same player
  const sameById = ready !== null && ready.id === player.id

  return (
    <div className="compare">
      <h2>Compare players</h2>
      <label className="compare-search">
        <span className="option-label">Compare with</span>
        <input
          className="search"
          type="search"
          placeholder="Search a player or team…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSameNote(false) }}
          aria-label="Compare with another player"
        />
      </label>
      {query.trim() !== '' && index !== null && results.length === 0 && <p className="muted">No players match “{query.trim()}”.</p>}
      {results.length > 0 && (
        <ul className="results">
          {results.map((p) => (
            <li key={p.file}>
              <button className="result-btn" onClick={() => pick(p)}>
                <strong>{p.name.trim()}</strong>
                <span className="muted"> {p.team} · {p.position} · {p.league}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {sameNote && <p className="note">That's {nameA} — the same player. Pick someone else to compare with.</p>}

      {other?.status === 'loading' && <p className="muted">Loading…</p>}
      {other?.status === 'error' && <p className="error">Couldn't load that player: {other.message}</p>}
      {ready && sameById && <p className="note">That's {nameA} — the same player. Pick someone else to compare with.</p>}
      {ready && !sameById && (
        <Comparison player={player} other={ready} range={range} mode={mode} format={format} scope={scope} stat={stat} onStatChange={setStat} onClear={clear} />
      )}
    </div>
  )
}

type CompareProps = {
  player: PlayerFile
  other: PlayerFile
  range: Range
  mode: CountBy
  format: FormatFilter
  scope: Scope
  stat: StatKey
  onStatChange: (s: StatKey) => void
  onClear: () => void
}

function Comparison({ player, other, range, mode, format, scope, stat, onStatChange, onClear }: CompareProps) {
  const nameA = player.name.trim()
  const nameB = other.name.trim()
  const seriesView = isSeriesMode(mode)
  const unit = seriesView ? 'series' : 'map'
  const a = view(player, range, mode, format, scope, stat)
  const b = view(other, range, mode, format, scope, stat)
  const wanted = range === 'all' ? Math.max(a.units.length, b.units.length) : range

  const warnings = [
    roleWarning(nameA, player.position, nameB, other.position),
    a.units.length > 0 ? sampleWarning(nameA, a.units.length, wanted, unit) : null,
    b.units.length > 0 ? sampleWarning(nameB, b.units.length, wanted, unit) : null,
  ].filter((w): w is string => w !== null)

  const column = (name: string, v: ReturnType<typeof view>, cls: string) => (
    <div className="compare-col">
      <h3><span className={`dot ${cls}`} /> {name}</h3>
      {v.shown.length === 0 ? (
        <p className="muted">No {seriesView || format !== 'all' ? 'Bo3 / Bo5 ' : ''}games match these choices for {name}.</p>
      ) : (
        <>
          <StatCards avg={v.avg} extra={seriesView ? seriesExtraCard(v.bars, mode, stat) : undefined} />
          <p className="muted small">{v.units.length} {unit === 'series' ? 'series' : v.units.length === 1 ? 'map' : 'maps'} · {v.shown.length} {v.shown.length === 1 ? 'game' : 'games'} in the cards</p>
        </>
      )}
    </div>
  )

  return (
    <div className="compare-result">
      <p>
        Comparing <strong>{nameA}</strong> with <strong>{nameB}</strong>{' '}
        <button className="more inline" onClick={onClear}>Clear</button>
      </p>
      <p className="muted small">Uses the Show / Count by / Format / Games choices above for both players.</p>
      {warnings.map((w) => <p key={w} className="note">{w}</p>)}

      <div className="compare-cols">
        {column(nameA, a, 'a')}
        {column(nameB, b, 'b')}
      </div>

      <CompareChart nameA={nameA} nameB={nameB} barsA={a.bars} barsB={b.bars} stat={stat} onStatChange={onStatChange} mode={mode} />

      <h3>Top champions</h3>
      <div className="compare-cols">
        <div className="compare-col">
          <h4><span className="dot a" /> {nameA}</h4>
          {a.shown.length === 0 ? <p className="muted">No games.</p> : <TopChampionCards games={a.shown} />}
        </div>
        <div className="compare-col">
          <h4><span className="dot b" /> {nameB}</h4>
          {b.shown.length === 0 ? <p className="muted">No games.</p> : <TopChampionCards games={b.shown} />}
        </div>
      </div>
    </div>
  )
}
