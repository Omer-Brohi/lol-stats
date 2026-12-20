import { useState } from 'react'
import { STATS, hitRate, parseLine, verdict, type StatKey } from '../lib/chart'
import { pairBars } from '../lib/compare'
import { countedValues, type Bar, type CountBy } from '../lib/series'

const W = 720, H = 280
const PAD = { top: 22, right: 16, bottom: 28, left: 34 }

function niceMax(max: number): number {
  if (max <= 4) return 4
  const step = max <= 20 ? 4 : max <= 100 ? 20 : 100
  return Math.ceil(max / step) * step
}

type Props = {
  nameA: string
  nameB: string
  barsA: Bar[] // newest first, for the chosen stat
  barsB: Bar[]
  stat: StatKey
  onStatChange: (stat: StatKey) => void
  mode: CountBy
}

/** Two players' bars next to each other, with one shared over/under line.
 *  Colour tells the players apart (purple / orange); a bar under the line is drawn faded. */
export default function CompareChart({ nameA, nameB, barsA, barsB, stat, onStatChange, mode }: Props) {
  const [lineText, setLineText] = useState<Record<string, string>>({})
  const lineKey = `${mode}:${stat}`
  const unit = mode === 'map' ? 'maps' : 'series'
  const label = STATS.find((s) => s.key === stat)!.label
  const text = lineText[lineKey] ?? ''
  const line = parseLine(text)
  const badInput = text.trim() !== '' && line === null

  const pairs = pairBars(barsA, barsB)
  const values = pairs.flatMap((p) => [p.a, p.b]).flatMap((b) => (b && b.status === 'ok' && b.value !== null ? [b.value] : []))
  const yMax = niceMax(Math.max(0, ...values, line ?? 0))
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const y = (v: number) => PAD.top + plotH * (1 - v / yMax)
  const slot = plotW / Math.max(pairs.length, 1)
  const barW = Math.min(slot * 0.38, 22)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * yMax * 10) / 10)
  const stub = plotH * 0.12

  const shownA = pairs.flatMap((p) => (p.a ? [p.a] : []))
  const shownB = pairs.flatMap((p) => (p.b ? [p.b] : []))
  const hitsA = line === null ? null : hitRate(countedValues(shownA), line)
  const hitsB = line === null ? null : hitRate(countedValues(shownB), line)
  const pct = (n: number, of: number) => Math.round((n / of) * 100)
  const hitText = (name: string, h: NonNullable<typeof hitsA>) =>
    h.counted === 0 ? `${name}: nothing counted` : `${name}: over ${line} in ${h.over} of ${h.counted} ${unit} (${pct(h.over, h.counted)}%)`

  const drawBar = (b: Bar | null, cx: number, cls: string, labelsOn: boolean) => {
    if (!b) return null
    if (b.status === 'short' || b.status === 'missed') {
      return (
        <g key={`${cls}${b.key}`}>
          <title>{b.tip}</title>
          <rect x={cx - barW / 2} y={y(0) - stub} width={barW} height={stub} rx={2} className="bar skipped" />
        </g>
      )
    }
    if (b.value === null) {
      return (
        <g key={`${cls}${b.key}`}>
          <title>{b.tip}</title>
          <text x={cx} y={y(0) - 4} textAnchor="middle" className="axis">–</text>
        </g>
      )
    }
    const faded = line !== null && verdict(b.value, line) === 'under' ? ' faded' : ''
    return (
      <g key={`${cls}${b.key}`}>
        <title>{b.tip}</title>
        <rect x={cx - barW / 2} y={y(b.value)} width={barW} height={Math.max(y(0) - y(b.value), 1)} rx={2} className={`bar ${cls}${faded}`} />
        {labelsOn && <text x={cx} y={y(b.value) - 4} textAnchor="middle" className="bar-label">{b.value}</text>}
      </g>
    )
  }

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
          <input className="line-input" inputMode="decimal" placeholder="e.g. 4.5" value={text}
            onChange={(e) => setLineText({ ...lineText, [lineKey]: e.target.value })} aria-invalid={badInput} />
        </label>
        {badInput && <span className="error">Type a number like 4.5</span>}
      </div>

      <p className="muted small legend">
        <span className="dot a" /> {nameA} <span className="dot b" /> {nameB}
        {line !== null && ' · a faded bar is under the line'}
      </p>
      {hitsA && hitsB && (
        <>
          <p className="hit-rate"><span className="dot a" /><strong>{hitText(nameA, hitsA)}</strong></p>
          <p className="hit-rate"><span className="dot b" /><strong>{hitText(nameB, hitsB)}</strong></p>
        </>
      )}

      {pairs.length === 0 || values.length === 0 ? (
        <p className="muted">No {label.toLowerCase()} data to chart for these {unit}.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label} per ${mode === 'map' ? 'map' : 'series'}, ${nameA} and ${nameB}, oldest to newest`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
              <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="axis">{t}</text>
            </g>
          ))}
          {pairs.map((p, i) => {
            const cx = PAD.left + slot * (i + 0.5)
            const gap = barW / 2 + 1
            return (
              <g key={i}>
                {drawBar(p.a, cx - gap, 'a', pairs.length <= 12)}
                {drawBar(p.b, cx + gap, 'b', pairs.length <= 12)}
              </g>
            )
          })}
          {line !== null && (
            <g>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(line)} y2={y(line)} className="line" />
              <text x={W - PAD.right} y={y(line) - 4} textAnchor="end" className="line-label">Line {line}</text>
            </g>
          )}
          <text x={PAD.left} y={H - 8} className="axis">older</text>
          <text x={W - PAD.right} y={H - 8} textAnchor="end" className="axis">latest</text>
        </svg>
      )}
      <p className="muted small">Bars are lined up from each player's latest {mode === 'map' ? 'map' : 'series'} backwards, so they're not from the same dates. Hover a bar for details.</p>
    </div>
  )
}
