import { useState } from 'react'
import { CHART_MAX_GAMES, STATS, chartWindow, hitRate, parseLine, verdict, type StatKey } from '../lib/chart'
import { countedValues, type Bar, type CountBy } from '../lib/series'

// Drawn as plain SVG (no chart library): one <rect> per bar is all we need.
const W = 720, H = 280
const PAD = { top: 22, right: 16, bottom: 28, left: 34 }

/** Round the top of the y-axis up to a tidy number so the ticks look normal. */
function niceMax(max: number): number {
  // a multiple of 4, because the axis has 4 gaps and we want whole-number ticks
  if (max <= 4) return 4
  const step = max <= 20 ? 4 : max <= 100 ? 20 : 100
  return Math.ceil(max / step) * step
}

type Props = {
  /** One bar per map (or per series), newest first. Everything selected, not just what the chart draws. */
  bars: Bar[]
  stat: StatKey
  onStatChange: (stat: StatKey) => void
  mode: CountBy
}

/** Bar chart with an optional over/under line. Draws the newest 30 bars; the hit rate also covers everything selected. */
export default function GameChart({ bars, stat, onStatChange, mode }: Props) {
  // One line per stat AND per "count by" mode: "4.5 kills" per map and "9.5 kills" over maps 1-3 are unrelated lines
  const [lineText, setLineText] = useState<Record<string, string>>({})
  const lineKey = `${mode}:${stat}`

  const seriesView = mode !== 'map'
  const unit = seriesView ? 'series' : 'maps'
  const shown = chartWindow(bars)
  const label = STATS.find((s) => s.key === stat)!.label
  const text = lineText[lineKey] ?? ''
  const line = parseLine(text)
  const badInput = text.trim() !== '' && line === null

  const real = shown.flatMap((b) => (b.value === null ? [] : [b.value]))
  const yMax = niceMax(Math.max(0, ...real, line ?? 0))
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const y = (v: number) => PAD.top + plotH * (1 - v / yMax)
  const slot = plotW / Math.max(shown.length, 1)
  const barW = Math.min(slot * 0.7, 40)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * yMax * 10) / 10)
  const stubHeight = plotH * 0.12 // grey "left out" bars are a short stub, not a value

  // Hit rate: over the bars drawn (so it matches what you see), and over everything selected
  const hits = line === null ? null : hitRate(countedValues(shown), line)
  const allHits = line === null ? null : hitRate(countedValues(bars), line)
  const leftOut = shown.filter((b) => b.status === 'short' || b.status === 'missed').length
  const pct = (n: number, of: number) => Math.round((n / of) * 100)

  return (
    <div className="chart-box">
      <div className="chart-controls">
        <label>
          Stat{' '}
          <select value={stat} onChange={(e) => onStatChange(e.target.value as StatKey)}>
            {STATS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label>
          Line{' '}
          <input
            className="line-input"
            inputMode="decimal"
            placeholder="e.g. 4.5"
            value={text}
            onChange={(e) => setLineText({ ...lineText, [lineKey]: e.target.value })}
            aria-invalid={badInput}
          />
        </label>
        {badInput && <span className="error">Type a number like 4.5</span>}
      </div>

      {bars.length > CHART_MAX_GAMES && (
        <p className="muted small">Chart shows the most recent {CHART_MAX_GAMES} of {bars.length} {unit}.</p>
      )}

      {hits && allHits && (
        <>
          <p className="hit-rate">
            {hits.counted === 0 ? (
              <>No {unit} with {label.toLowerCase()} counted.</>
            ) : (
              <>
                <strong>Over {line} in {hits.over} of {hits.counted} {unit}</strong> ({pct(hits.over, hits.counted)}%)
                <span className="muted"> · under in {hits.under}{hits.exact > 0 && `, exactly on the line in ${hits.exact}`}</span>
              </>
            )}
          </p>
          {shown.length < bars.length && allHits.counted > 0 && (
            <p className="hit-rate all">
              Over in {allHits.over} of {allHits.counted} ({pct(allHits.over, allHits.counted)}%) across all
              <span className="muted"> · under in {allHits.under}{allHits.exact > 0 && `, exactly on the line in ${allHits.exact}`}</span>
            </p>
          )}
          {leftOut > 0 && <p className="muted small">{leftOut} grey {leftOut === 1 ? 'bar is' : 'bars are'} left out of the hit rate (the series was too short, or the player sat out a map).</p>}
        </>
      )}

      {shown.length === 0 ? (
        <p className="muted">Nothing to chart.</p>
      ) : real.length === 0 && leftOut === 0 ? (
        <p className="muted">No {label.toLowerCase()} data to chart for these {unit}.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label} per ${seriesView ? 'series' : 'map'}, oldest to newest`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
              <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="axis">{t}</text>
            </g>
          ))}
          {shown.map((b, i) => {
            const cx = PAD.left + slot * (i + 0.5)
            if (b.status === 'short' || b.status === 'missed') {
              return (
                <g key={b.key}>
                  <title>{b.tip}</title>
                  <rect x={cx - barW / 2} y={y(0) - stubHeight} width={barW} height={stubHeight} rx={2} className="bar skipped" />
                  {shown.length <= 14 && <text x={cx} y={y(0) - stubHeight - 4} textAnchor="middle" className="bar-label muted-label">{b.note}</text>}
                </g>
              )
            }
            if (b.value === null) {
              return (
                <g key={b.key}>
                  <title>{b.tip}</title>
                  <text x={cx} y={y(0) - 4} textAnchor="middle" className="axis">–</text>
                </g>
              )
            }
            const cls = line === null ? 'bar' : `bar ${verdict(b.value, line)}`
            return (
              <g key={b.key}>
                <title>{b.tip}</title>
                <rect x={cx - barW / 2} y={y(b.value)} width={barW} height={Math.max(y(0) - y(b.value), 1)} rx={2} className={cls} />
                {shown.length <= 20 && <text x={cx} y={y(b.value) - 4} textAnchor="middle" className="bar-label">{b.value}</text>}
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
      {(line !== null || leftOut > 0) && (
        <p className="muted small legend">
          {line !== null && <><span className="dot over" /> over <span className="dot under" /> under <span className="dot exact" /> exactly on the line</>}
          {leftOut > 0 && <><span className="dot skipped" /> left out (hover for why)</>}
        </p>
      )}
      <p className="muted small">Hover a bar for details.</p>
    </div>
  )
}
