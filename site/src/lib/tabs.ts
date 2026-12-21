/** The tabs on the player page. `key` is what goes in the URL: #/player/faker?tab=h2h */
export const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'champions', label: 'Champions' },
  { key: 'h2h', label: 'Head-to-head' },
  { key: 'compare', label: 'Compare' },
  { key: 'line', label: 'Line Checker' },
] as const

export type TabKey = (typeof TABS)[number]['key']

export const DEFAULT_TAB: TabKey = 'overview'

/** Turn the `tab` value from the URL into a tab. Missing or unknown values fall back to Overview. */
export function parseTab(value: string | null): TabKey {
  return TABS.find((t) => t.key === value)?.key ?? DEFAULT_TAB
}
