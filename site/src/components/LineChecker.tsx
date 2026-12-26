import { useEffect, useState } from 'react'
import { loadBacktest, loadTeams } from '../lib/data'
import { STATS, parseLine, type StatKey } from '../lib/chart'
import { EMPTY_ENTRY, LC_COUNTS, backtestMode, championCounts, checkLine, checkOdds, countedMaps, lineKey, lineWarning, type LcCount, type LineEntry, type MatchFormat } from '../lib/lineChecker'
import { MIN_EDGE, MIN_MAPS, SETTINGS } from '../lib/projection'
import { ROLES, factorFromFile } from '../lib/teams'
import type { FormatFilter } from '../lib/series'
import type { BacktestFile, BacktestResult, Game, Role, TeamsFile } from '../lib/types'

const pct = (x: number | null, digits = 1) => (x === null ? '–' : `${(x * 100).toFixed(digits)}%`)
const signedPct = (x: number | null) => (x === null ? '–' : `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`)
const num = (x: number | null, digits = 2) => (x === null ? '–' : x.toFixed(digits))
const statName = (stat: StatKey) => (stat === 'cs' ? 'CS' : stat)
const ROLE_NAMES: Record<Role, string> = { top: 'top laners', jng: 'junglers', mid: 'mid laners', bot: 'bot laners', sup: 'supports' }
const DISCLAIMER = 'Estimates from past stats, not guarantees. For informational and entertainment purposes only. Not betting advice. 18+.'

type Props = {
  games: Game[] // the player's maps after the page's Games and Format filters, newest first
  position: string
  format: FormatFilter // the page's Format filter
  filterText: string // e.g. "Domestic, Bo3 only" (for the sample line)
}

/** Line Checker tab: stat + line + odds → expected value, P(Over) / P(Under), edge and a verdict, plus how well the model did in the past. */
export default function LineChecker({ games, position, format, filterText }: Props) {
  const [stat, setStat] = useState<StatKey>('kills')
  const [count, setCount] = useState<LcCount>('map')
  const [matchPick, setMatchPick] = useState<MatchFormat>('Bo3')
  const [team, setTeam] = useState('')
  const [champion, setChampion] = useState('')
  // One line + odds per stat and per number of maps counted, so a per-map line never carries over to a series total
  const [entries, setEntries] = useState<Record<string, LineEntry>>({})
  const [teams, setTeams] = useState<TeamsFile | null | undefined>(undefined) // undefined = loading, null = not built
  const [backtest, setBacktest] = useState<BacktestFile | null | undefined>(undefined)

  useEffect(() => {
    loadTeams().then(setTeams).catch(() => setTeams(null))
    loadBacktest().then(setBacktest).catch(() => setBacktest(null))
  }, [])

  const role = (ROLES as string[]).includes(position) ? (position as Role) : null
  const match: MatchFormat = format === 'all' ? matchPick : format
  const maps = countedMaps(count, match)
  const key = lineKey(stat, maps)
  const { line: lineText, over: overText, under: underText } = entries[key] ?? EMPTY_ENTRY
  const setEntry = (change: Partial<LineEntry>) => setEntries({ ...entries, [key]: { ...(entries[key] ?? EMPTY_ENTRY), ...change } })
  const line = parseLine(lineText)
  const odds = checkOdds(overText, underText)
  const opp = teams && team && role ? factorFromFile(teams, team, role, stat) : null
  const result = checkLine(games, stat, line, maps, opp, champion || null, odds.fair)
  const p = result.projection
  const season = p.season
  const j = result.judgement
  const champs = championCounts(games)
  const name = statName(stat)
  const countLabel = maps === 1 ? 'per map' : maps === 2 ? 'maps 1+2' : 'maps 1-3'

  return (
    <div className="line-checker">
      <h2>Line Checker</h2>
      <p className="note"><strong>{DISCLAIMER}</strong></p>
      <p className="muted small">
        Uses every map that matches the Games and Format filters above ({games.length} {games.length === 1 ? 'map' : 'maps'}). The Show choice doesn't apply here:
        the model uses its own windows (the last {SETTINGS.recentMaps} maps, the latest year, and the year before that).
      </p>

      <div className="options">
        <div>
          <span className="option-label">Stat</span>
          <div className="toggle" role="group" aria-label="Stat">
            {STATS.map((s) => <button key={s.key} className={stat === s.key ? 'active' : ''} onClick={() => setStat(s.key)}>{s.label}</button>)}
          </div>
        </div>
        <div>
          <span className="option-label">Count by</span>
          <div className="toggle" role="group" aria-label="Maps counted">
            {LC_COUNTS.map((c) => <button key={c.key} className={count === c.key ? 'active' : ''} onClick={() => setCount(c.key)}>{c.label}</button>)}
          </div>
        </div>
        {count === 'auto' && format === 'all' && (
          <div>
            <span className="option-label">Match is</span>
            <div className="toggle" role="group" aria-label="Match format">
              {(['Bo3', 'Bo5'] as const).map((m) => <button key={m} className={matchPick === m ? 'active' : ''} onClick={() => setMatchPick(m)}>{m}</button>)}
            </div>
          </div>
        )}
      </div>

      <div className="lc-inputs">
        <label>
          <span className="option-label">Line ({countLabel})</span>
          <input className="line-input" inputMode="decimal" placeholder="e.g. 4.5" value={lineText}
            aria-invalid={lineText.trim() !== '' && line === null} onChange={(e) => setEntry({ line: e.target.value })} />
        </label>
        <label>
          <span className="option-label">Over odds</span>
          <input className="line-input" placeholder="-120 or 1.83" value={overText} aria-invalid={odds.overBad} onChange={(e) => setEntry({ over: e.target.value })} />
        </label>
        <label>
          <span className="option-label">Under odds</span>
          <input className="line-input" placeholder="-110 or 1.91" value={underText} aria-invalid={odds.underBad} onChange={(e) => setEntry({ under: e.target.value })} />
        </label>
        <label className="wide">
          <span className="option-label">Opponent team (optional)</span>
          <TeamSelect teams={teams} value={team} onChange={setTeam} homeLeague={games.find((g) => !g.isInternational)?.league ?? null} disabled={!role} />
        </label>
        <label className="wide">
          <span className="option-label">Champion (optional)</span>
          <select className="pick" value={champion} onChange={(e) => setChampion(e.target.value)}>
            <option value="">Any champion</option>
            {champs.map((c) => <option key={c.champion} value={c.champion}>{c.champion} ({c.maps} {c.maps === 1 ? 'map' : 'maps'})</option>)}
          </select>
        </label>
      </div>

      {(odds.overBad || odds.underBad) && <p className="error small">Odds look like American (-120, +150) or decimal (1.83). Check what you typed.</p>}
      {teams === null && <p className="note small">Team data isn't built yet, so the opponent adjustment is off. Run <code>cd site && npm run model</code>.</p>}
      {team && teams && role && !opp && <p className="note small">No data for {team} against {ROLE_NAMES[role]}, so no opponent adjustment.</p>}
      {count === 'maps13' && format !== 'Bo5' && (
        <p className="note small">A Bo3 can end 2-0, so map 3 may not be played (books often void the bet then). The estimate assumes all 3 maps are played.</p>
      )}

      {result.expected === null ? (
        <p className="muted">No maps with {name} data match these filters, so there's nothing to estimate.</p>
      ) : (
        <>
          <div className="cards">
            <div className="card">
              <div className="card-label">Expected {name}, {countLabel}</div>
              <div className="card-value">{num(result.expected, stat === 'cs' ? 0 : 2)}</div>
              <div className="card-sub">{maps > 1 ? `${num(p.perMap, stat === 'cs' ? 0 : 2)} per map × ${maps}` : 'one map'}</div>
            </div>
            <div className="card">
              <div className="card-label">P(Over {line ?? '…'})</div>
              <div className="card-value">{result.probs ? pct(result.probs.over) : '–'}</div>
              {result.probs && result.probs.exact > 0 && <div className="card-sub">Exactly {line}: {pct(result.probs.exact)} (a push)</div>}
            </div>
            <div className="card">
              <div className="card-label">P(Under {line ?? '…'})</div>
              <div className="card-value">{result.probs ? pct(result.probs.under) : '–'}</div>
            </div>
            <div className="card">
              <div className="card-label">Edge vs fair odds</div>
              <div className="card-value">{j?.edgeOver === null || !j ? '–' : signedPct(Math.max(j.edgeOver, j.edgeUnder!))}</div>
              <div className="card-sub">{j && j.edgeOver !== null ? `Over ${signedPct(j.edgeOver)} · Under ${signedPct(j.edgeUnder)}` : 'needs a line and both odds'}</div>
            </div>
          </div>

          {line === null && <p className="muted">Type a line to see the chances of going over and under.</p>}
          {line !== null && lineWarning(line, result.expected, countLabel) && <p className="note warn">{lineWarning(line, result.expected, countLabel)}</p>}
          {j && (
            <p className={`verdict ${j.verdict}`}>
              <strong>{j.verdict === 'over' ? 'Lean Over' : j.verdict === 'under' ? 'Lean Under' : 'No Edge'}</strong>
              <span>{j.reason}</span>
            </p>
          )}

          {odds.impliedOver !== null && odds.impliedUnder !== null && odds.fair && (
            <p className="small">
              Implied by the odds: Over {pct(odds.impliedOver)} + Under {pct(odds.impliedUnder)} = {pct(odds.impliedOver + odds.impliedUnder)}.
              The bookmaker's margin is {pct(odds.fair.margin)}; without it the fair chances are Over {pct(odds.fair.over)} and Under {pct(odds.fair.under)}.
              {result.probs && result.probs.exact > 0 && ` "Exactly ${line}" is a push (stake back), so the model's Over is compared as ${pct(j?.overNoPush ?? null)} of the decided outcomes.`}
            </p>
          )}

          <p className="sample">
            Based on <strong>{season.used} {season.used === 1 ? 'map' : 'maps'}</strong>: {season.maps} from {season.year}
            {season.prevYear && ` and ${season.prevMaps} from ${season.prevYear}`}{filterText ? ` (${filterText})` : ''}, newest {games[0].date.slice(0, 10)}
            {result.projection.champ && `, ${result.projection.champ.maps} on ${result.projection.champ.champion}`}
            {opp && `, opponent ${opp.team}: ${opp.maps} maps`}.
            {season.used < MIN_MAPS && ` A Lean needs at least ${MIN_MAPS} maps and an edge of ${pct(MIN_EDGE, 0)} or more.`}
          </p>
          {season.prevYear && season.maps < SETTINGS.seasonK && (
            <p className="note small">Only {season.maps} {season.maps === 1 ? 'map' : 'maps'} from {season.year} so far, so maps from {season.prevYear} still make up a large part of this estimate.</p>
          )}
          {p.maps < games.length && <p className="muted small">{games.length - p.maps} maps have no {name} data (partial games) and are left out.</p>}

          <details className="breakdown" open>
            <summary>How we got this number</summary>
            <ul>
              <li>Recent form: <strong>{num(p.recent)}</strong> (last {Math.min(SETTINGS.recentMaps, p.maps)} maps, a map's weight halves every {SETTINGS.halfLife} maps back)</li>
              <li>Season average: <strong>{num(p.season.avg)}</strong> (
                {season.prevYear
                  ? <>{season.year}: {num(season.yearAvg)} over {season.maps} {season.maps === 1 ? 'map' : 'maps'}, mixed with {season.prevYear}'s {num(season.prevAvg)}, which counts as {season.prevWeight} extra {season.prevWeight === 1 ? 'map' : 'maps'}</>
                  : <>{season.year}, {season.maps} {season.maps === 1 ? 'map' : 'maps'}</>})
              </li>
              <li>Blend: {Math.round(SETTINGS.recentWeight * 100)}% recent + {Math.round((1 - SETTINGS.recentWeight) * 100)}% season = <strong>{num(p.blend)}</strong></li>
              <li>
                Opponent:{' '}
                {opp && role ? (
                  <>{opp.team} gives up {num(opp.allowed)} {name} per map to {ROLE_NAMES[role]} (last {opp.maps} maps) vs {num(opp.leagueAvg)} on average in {opp.league} → <strong>×{num(opp.factor, 3)}</strong> (pulled toward 1.0, as if it had {SETTINGS.teamK} extra average maps)</>
                ) : 'none picked (×1)'}
              </li>
              <li>
                Champion:{' '}
                {p.champ ? (
                  <>{p.champ.champion}: {p.champ.maps} maps, average {num(p.champ.champAvg)} vs {num(p.champ.overall)} overall → <strong>×{num(p.champ.factor, 3)}</strong> (pulled toward the overall average, as if it had {SETTINGS.champK} extra average maps)</>
                ) : 'any (×1)'}
              </li>
              <li>Expected per map: <strong>{num(p.perMap)}</strong>{maps > 1 && <>; × {maps} maps = <strong>{num(result.expected)}</strong></>}</li>
              <li>
                Chances: a negative binomial with this average and a spread setting of r = {num(result.dist?.r ?? null, 1)} (variance = mean + mean² ÷ r),
                because real {name} numbers vary more than a Poisson allows.
              </li>
            </ul>
          </details>
        </>
      )}

      <BacktestPanel backtest={backtest} stat={stat} maps={maps} />
      <p className="note small">{DISCLAIMER}</p>
    </div>
  )
}

function TeamSelect({ teams, value, onChange, homeLeague, disabled }: {
  teams: TeamsFile | null | undefined; value: string; onChange: (v: string) => void; homeLeague: string | null; disabled: boolean
}) {
  if (!teams) return <select className="pick" disabled><option>{teams === undefined ? 'Loading teams…' : 'No team data'}</option></select>
  const groups = new Map<string, TeamsFile['teams']>()
  for (const t of teams.teams) {
    const key = t.league ?? 'International only'
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  // The player's own league first, then A-Z, international-only teams last
  const order = [...groups.keys()].sort((a, b) =>
    (a === homeLeague ? -1 : b === homeLeague ? 1 : 0) || (a === 'International only' ? 1 : b === 'International only' ? -1 : 0) || a.localeCompare(b))
  return (
    <select className="pick" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">No opponent adjustment</option>
      {order.map((league) => (
        <optgroup key={league} label={league}>
          {groups.get(league)!.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

function BacktestPanel({ backtest, stat, maps }: { backtest: BacktestFile | null | undefined; stat: StatKey; maps: number }) {
  if (backtest === undefined) return null
  if (backtest === null) {
    return <p className="note small">The backtest hasn't been built yet. Run <code>cd site && npm run model</code>.</p>
  }
  const mode = backtestMode(maps)
  const res: BacktestResult | undefined = backtest.stats[stat]?.[mode]
  const unit = maps === 1 ? 'maps' : 'series'
  const what = `${statName(stat)}, ${maps === 1 ? 'per map' : maps === 2 ? 'maps 1+2' : 'maps 1-3 (Bo5s)'}`
  if (!res) return <p className="muted small">No backtest for {what}.</p>
  const better = (res.brierNaive - res.brier) / res.brierNaive
  const mid = res.buckets.find((b) => b.from === 0.5) // the 50-60% group
  return (
    <div className="backtest">
      <h3>How accurate has it been? ({what})</h3>
      <p className="small">
        We replayed <strong>{res.predictions.toLocaleString()} past {unit}</strong> ({backtest.from} to {backtest.to}), predicting each one using only games from
        before that day, and checked {res.lines.toLocaleString()} lines near each prediction.
        {mid && <> When the model said Over was <strong>50-60%</strong> likely (on average {pct(mid.avgPredicted)}), it went over <strong>{pct(mid.hitRate)}</strong> of the time.</>}
        {' '}Its average squared miss (Brier score, lower is better) is <strong>{res.brier.toFixed(3)}</strong>, against {res.brierNaive.toFixed(3)} for
        the simple "how often did the player go over in the last 10" rate: {better >= 0 ? `${pct(better, 0)} better` : `${pct(-better, 0)} worse`}.
      </p>
      <div className="table-wrap">
        <table className="calibration">
          <thead>
            <tr><th>Model said Over</th><th>Average said</th><th>Actually went over</th><th>Lines checked</th></tr>
          </thead>
          <tbody>
            {res.buckets.map((b) => (
              <tr key={b.from} className={b.n < 200 ? 'muted' : ''}>
                <td>{Math.round(b.from * 100)}-{Math.round(b.to * 100)}%</td>
                <td>{pct(b.avgPredicted)}</td>
                <td>{pct(b.hitRate)}</td>
                <td>{b.n.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Well calibrated means the last two columns are close. We have no old sportsbook odds, so this tests the chances, not betting profit.
        The backtest covers every player's games (not the filters above), used the champion actually played for single maps, and no champion for series.
      </p>
    </div>
  )
}
