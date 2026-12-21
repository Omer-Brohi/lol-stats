import { describe, expect, it } from 'vitest'
import { parseTab } from './tabs'

describe('parseTab', () => {
  it('accepts every real tab key', () => {
    expect(parseTab('overview')).toBe('overview')
    expect(parseTab('champions')).toBe('champions')
    expect(parseTab('h2h')).toBe('h2h')
    expect(parseTab('compare')).toBe('compare')
    expect(parseTab('line')).toBe('line')
  })
  it('falls back to overview for a missing or unknown tab', () => {
    expect(parseTab(null)).toBe('overview')
    expect(parseTab('')).toBe('overview')
    expect(parseTab('nonsense')).toBe('overview')
  })
})
