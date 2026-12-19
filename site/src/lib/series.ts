// Series view: group a player's maps into series (Bo3 / Bo5 matches) and add a stat up over chosen maps.
import type { StatKey } from './chart'
import { selectGames, type Range } from './chart'
import type { Game } from './types'

export type CountBy = 'auto' | 'map' | 'maps12' | 'maps13' | 'full'
export const COUNT_BY: { key: CountBy; label: string }[] = [
  { key: 'auto', label: 'Auto' },
  { key: 'map', label: 'Per map' },
  { key: 'maps12', label: 'Maps 1+2' },
  { key: 'maps13', label: 'Maps 1-3' },
  { key: 'full', label: 'Full series' },
]

export type FormatFilter = 'all' | 'Bo3' | 'Bo5'
export const FORMAT_FILTERS: { key: FormatFilter; label: string }[] = [
  { key: 'all', label: 'All formats' },
  { key: 'Bo3', label: 'Bo3 only' },
  { key: 'Bo5', label: 'Bo5 only' },
]

/** One series as one player saw it. `games` are the maps the player played, in map order. */
export type SeriesGroup = {
  id: string
  format: 'Bo3' | 'Bo5'
  date: string // first map's date
  opponentTeam: string | null
  wins: number // maps won by the player's team
  losses: number
  maps: number // maps played in the whole series (the player may have missed some)
  games: Game[]
}

/** One bar / one counted item: a single map, or a whole series. */
export type Unit = { key: string; date: string; games: Game[]; series: SeriesGroup | null }

export const isSeriesMode = (mode: CountBy): boolean => mode !== 'map'

/** Series with a known Bo3 / Bo5 format, newest first. Bo1 and unclear series are left out. */
export function groupSeries(games: Game[]): SeriesGroup[] {
  const byId = new Map<string, Game[]>()
  for (const g of games) {
    if (g.series?.format !== 'Bo3' && g.series?.format !== 'Bo5') continue
    byId.set(g.series.id, [...(byId.get(g.series.id) ?? []), g])
  }
  const groups: SeriesGroup[] = []
  for (const [id, list] of byId) {
    const maps = list.sort((a, b) => a.series!.map - b.series!.map)
    const first = maps[0]
    groups.push({
      id, format: first.series!.format as 'Bo3' | 'Bo5', date: first.date, opponentTeam: first.opponentTeam,
      wins: first.series!.wins, losses: first.series!.losses, maps: first.series!.maps, games: maps,
    })
  }
  return groups.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/** Which map numbers a series counts in this mode. */
export function countedMaps(mode: CountBy, s: SeriesGroup): number[] {
  const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
  switch (mode) {
    case 'maps12': return upTo(2)
    case 'maps13': return upTo(3)
    case 'full': return upTo(s.maps)
    case 'auto': return upTo(s.format === 'Bo5' ? 3 : 2) // Bo3: maps 1+2, Bo5: maps 1-3
    default: return []
  }
}

/** "map 1", "maps 1+2", "maps 1-3" */
export function mapsText(maps: number[]): string {
  if (maps.length === 1) return `map ${maps[0]}`
  if (maps.length === 2) return `maps ${maps[0]}+${maps[1]}`
  return `maps ${maps[0]}-${maps[maps.length - 1]}`
}

/** The newest units in the range. Per map: every map (the format filter keeps only maps from that format). Series modes: Bo3 / Bo5 series. */
export function selectUnits(games: Game[], mode: CountBy, format: FormatFilter, range: Range): Unit[] {
  let units: Unit[]
  if (isSeriesMode(mode)) {
    units = groupSeries(games)
      .filter((s) => format === 'all' || s.format === format)
      .map((s) => ({ key: s.id, date: s.date, games: s.games, series: s }))
  } else {
    units = games
      .filter((g) => format === 'all' || g.series?.format === format)
      .map((g) => ({ key: g.gameId, date: g.date, games: [g], series: null }))
  }
  return selectGames(units, range)
}

/** All maps of the units, newest first (for the table and the stat cards). */
export const unitGames = (units: Unit[]): Game[] => units.flatMap((u) => [...u.games].reverse())

/** Number of Bo1 / unclear-format games that series view leaves out. */
export const leftOutGames = (games: Game[]): number =>
  games.filter((g) => g.series?.format !== 'Bo3' && g.series?.format !== 'Bo5').length

// ---- bars ----

/** ok = counts. short = the series is too short for these maps ("no map 3"). missed = the player sat out a counted map.
 *  nodata = a counted map has no stat (partial data). Only "ok" bars count in the hit rate. */
export type BarStatus = 'ok' | 'short' | 'missed' | 'nodata'
export type Bar = { key: string; date: string; value: number | null; status: BarStatus; note: string; tip: string }

const statName = (stat: StatKey) => (stat === 'cs' ? 'CS' : stat)

export function makeBar(unit: Unit, mode: CountBy, stat: StatKey): Bar {
  const name = statName(stat)
  const day = unit.date.slice(0, 10)

  if (!unit.series) {
    const g = unit.games[0]
    const result = g.result === 1 ? ' (win)' : g.result === 0 ? ' (loss)' : ''
    const fmt = g.series?.format ? `${g.series.format} · map ${g.series.map} · ` : ''
    const v = g[stat]
    const base = `${day} · ${fmt}${g.champion} vs ${g.opponentTeam ?? '?'}`
    return v === null
      ? { key: unit.key, date: unit.date, value: null, status: 'nodata', note: '', tip: `${base}: no ${name} data` }
      : { key: unit.key, date: unit.date, value: v, status: 'ok', note: '', tip: `${base}: ${v} ${name}${result}` }
  }

  const s = unit.series
  const wanted = countedMaps(mode, s)
  const score = `${s.wins > s.losses ? 'won' : 'lost'} ${s.wins}-${s.losses}`
  const head = `${day} · ${s.format} vs ${s.opponentTeam ?? '?'}, ${score}, ${mapsText(wanted)}`
  const bar = (status: BarStatus, value: number | null, note: string, text: string): Bar =>
    ({ key: unit.key, date: unit.date, value, status, note, tip: `${head}: ${text}` })

  if (s.maps < wanted[wanted.length - 1]) {
    const missing = wanted[wanted.length - 1]
    return bar('short', null, `no map ${missing}`, `no map ${missing} (series ended after ${s.maps}), left out`)
  }
  const played = wanted.map((n) => unit.games.find((g) => g.series?.map === n))
  const sat = wanted.find((_, i) => !played[i])
  if (sat !== undefined) return bar('missed', null, `no map ${sat}`, `didn't play map ${sat}, left out`)
  const values = played.map((g) => g![stat])
  if (values.some((v) => v === null)) return bar('nodata', null, '', `no ${name} data for these maps`)
  const total = (values as number[]).reduce((a, b) => a + b, 0)
  return bar('ok', total, '', `${total} ${name}`)
}

export const makeBars = (units: Unit[], mode: CountBy, stat: StatKey): Bar[] => units.map((u) => makeBar(u, mode, stat))

/** Values that count toward the hit rate (everything that isn't "ok" becomes null and is skipped). */
export const countedValues = (bars: Bar[]): (number | null)[] => bars.map((b) => (b.status === 'ok' ? b.value : null))

/** Average of the bars that count (status "ok"). `left` = bars skipped (short series, sat-out map, missing data). */
export function barAverage(bars: Bar[]): { avg: number | null; counted: number; left: number } {
  const values = countedValues(bars).filter((v): v is number => v !== null)
  const total = values.reduce((a, b) => a + b, 0)
  return { avg: values.length ? total / values.length : null, counted: values.length, left: bars.length - values.length }
}

/** Words for the stat card: "maps 1-3" / "full series" / "auto". */
export const countText = (mode: CountBy): string =>
  mode === 'maps12' ? 'maps 1+2' : mode === 'maps13' ? 'maps 1-3' : mode === 'full' ? 'full series' : 'auto'
