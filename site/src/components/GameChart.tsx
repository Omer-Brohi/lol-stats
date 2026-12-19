import { useState } from 'react'
import { CHART_MAX_GAMES, STATS, chartGames, hitRate, parseLine, verdict, type StatKey } from '../lib/chart'
import type { Game } from '../lib/types'

// Drawn as plain SVG (no chart library): one <rect> per game is all we need.
const W = 720, H = 280
const PAD = { top: 22, right: 16, bottom: 28, left: 34 }

/** Round the top of the y-axis up to a tidy number so the ticks look normal. */
function niceMax(max: number): number {
  if (max <= 5) return 5
  const step = max <= 20 ? 5 : max <= 100 ? 20 : 100
  return Math.ceil(max / step) * step
}

type Props = { games: Game[]; totalSelected: number }

/** Bar chart of one stat per game, with an optional over/under line. `games` is newest first. */
export default function GameChart({ games, totalSelected }: Props) {
  const [stat, setStat] = useState<StatKey>('kills')
  // One line text per stat, because "4.5 kills" and "4.5 deaths" are unrelated lines
  const [lineText, setLineText] = useState<Record<StatKey, string>>({ kills: '', deaths: '', assists: '', cs: '' })

  const shown = chartGames(games)
  const label = STATS.find((s) => s.key === stat)!.label
  const line = parseLine(lineText[stat])
  const badInput = lineText[stat].trim() !== '' && line === null

  const values = shown.map((g) => g[stat])
  const real = values.filter((v): v is number => v !== null)
  const yMax = niceMax(Math.max(0, ...real, line ?? 0))
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const y = (v: number) => PAD.top + plotH * (1 - v / yMax)
  const slot = plotW / Math.max(shown.length, 1)
  const barW = Math.min(slot * 0.7, 40)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * yMax * 10) / 10)

  // Hit rate is over the games drawn in the chart, so it always matches the bars
  const hits = line === null ? null : hitRate(values, line)

  return (
    <div className="chart-box">
      <div className="chart-controls">
        <label>
          Stat{' '}
          <select value={stat} onChange={(e) => setStat(e.target.value as StatKey)}>
            {STATS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label>
          Line{' '}
          <input
            className="line-input"
            inputMode="decimal"
            placeholder="e.g. 4.5"
            value={lineText[stat]}
            onChange={(e) => setLineText({ ...lineText, [stat]: e.target.value })}
            aria-invalid={badInput}
          />
        </label>
        {badInput && <span className="error">Type a number like 4.5</span>}
      </div>

      {totalSelected > CHART_MAX_GAMES && (
        <p className="muted small">Chart shows the most recent {CHART_MAX_GAMES} of {totalSelected} games.</p>
      )}

      {hits && (
        <p className="hit-rate">
          {hits.counted === 0 ? (
            <>No games with {label.toLowerCase()} recorded.</>
          ) : (
            <>
              <strong>Over in {hits.over} of {hits.counted}</strong> ({Math.round((hits.over / hits.counted) * 100)}%)
              <span className="muted"> · under in {hits.under}{hits.exact > 0 && `, exactly on the line in ${hits.exact}`}</span>
            </>
          )}
        </p>
      )}

      {shown.length === 0 || real.length === 0 ? (
        <p className="muted">No {label.toLowerCase()} data to chart for these games.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label} per game, oldest to newest`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
              <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="axis">{t}</text>
            </g>
          ))}
          {shown.map((g, i) => {
            const v = g[stat]
            const cx = PAD.left + slot * (i + 0.5)
            const date = g.date.slice(0, 10)
            if (v === null) {
              return (
                <g key={g.gameId}>
                  <title>{`${date} vs ${g.opponentTeam ?? '?'}: no ${label.toLowerCase()} data`}</title>
                  <text x={cx} y={y(0) - 4} textAnchor="middle" className="axis">–</text>
                </g>
              )
            }
            const cls = line === null ? 'bar' : `bar ${verdict(v, line)}`
            return (
              <g key={g.gameId}>
                <title>{`${date} · ${g.champion} vs ${g.opponentTeam ?? '?'}: ${v} ${label.toLowerCase()}${g.result === 1 ? ' (win)' : g.result === 0 ? ' (loss)' : ''}`}</title>
                <rect x={cx - barW / 2} y={y(v)} width={barW} height={Math.max(y(0) - y(v), 1)} rx={2} className={cls} />
                {shown.length <= 20 && <text x={cx} y={y(v) - 4} textAnchor="middle" className="bar-label">{v}</text>}
              </g>
            )
          })}
          {line !== null && (
            <g>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(line)} y2={y(line)} className="line" />
              <text x={W - PAD.right} y={y(line) - 4} textAnchor="end" className="line-label">Line {line}</text>
            </g>
          )}
          <text x={PAD.left} y={H - 8} className="axis">{shown[0].date.slice(0, 10)}</text>
          <text x={W - PAD.right} y={H - 8} textAnchor="end" className="axis">{shown[shown.length - 1].date.slice(0, 10)} (latest)</text>
        </svg>
      )}
      {line !== null && (
        <p className="muted small legend">
          <span className="dot over" /> over <span className="dot under" /> under <span className="dot exact" /> exactly on the line
        </p>
      )}
    </div>
  )
}
