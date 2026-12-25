/** The only outside links allowed on the site: the credits for the data we use. */
export const CREDIT_LINKS = {
  oraclesElixir: 'https://oracleselixir.com/',
  leaguepedia: 'https://lol.fandom.com/',
  ccBySa: 'https://creativecommons.org/licenses/by-sa/3.0/',
} as const

/** "2026-12-22T06:09:06+00:00" → "22 December 2026". In UTC, so everyone sees the same day. null if it isn't a date. */
export function formatUpdated(updatedAt: string): string | null {
  const date = new Date(updatedAt)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
