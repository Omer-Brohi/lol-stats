// Sportsbook odds: read what the user typed, turn it into a chance, and take the bookmaker's margin out.

export type Odds = { decimal: number; kind: 'american' | 'decimal' }

/**
 * Reads American odds ("-120", "+150", "150") or decimal odds ("1.83", "2,10").
 * A + or - sign, or a number of 100 and up, means American. A number between 1 and 100 means decimal.
 * Returns null for blank or impossible input (e.g. "-50", "1", "0.8").
 */
export function parseOdds(text: string): Odds | null {
  const t = text.trim().replace('−', '-').replace(',', '.') // "−" is the typographic minus some sites use
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null
  const value = Number(t)
  const signed = t.startsWith('+') || t.startsWith('-')
  if (signed || value >= 100) {
    // American: -120 = risk 120 to win 100; +150 = risk 100 to win 150
    if (Math.abs(value) < 100) return null
    return { decimal: value > 0 ? 1 + value / 100 : 1 + 100 / -value, kind: 'american' }
  }
  return value > 1 ? { decimal: value, kind: 'decimal' } : null
}

/** The chance the price implies, margin included: 1 / decimal odds. */
export const impliedProb = (odds: Odds): number => 1 / odds.decimal

export type Fair = { over: number; under: number; margin: number }

/**
 * Removes the bookmaker's margin by scaling both chances so they add up to 100%
 * (the simple "multiplicative" method). margin = how far over 100% the two prices add up.
 */
export function removeMargin(over: number, under: number): Fair {
  const total = over + under
  return { over: over / total, under: under / total, margin: total - 1 }
}
