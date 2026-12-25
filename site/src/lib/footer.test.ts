import { describe, expect, it } from 'vitest'
import { formatUpdated } from './footer'

describe('formatUpdated', () => {
  it('shows the day in plain words', () => {
    expect(formatUpdated('2026-12-22T06:09:06+00:00')).toBe('22 December 2026')
  })

  it('uses the UTC day, wherever the visitor is', () => {
    expect(formatUpdated('2026-12-31T23:59:00+00:00')).toBe('31 December 2026')
    expect(formatUpdated('2027-01-01T00:01:00+00:00')).toBe('1 January 2027')
  })

  it('gives null for something that is not a date', () => {
    expect(formatUpdated('')).toBeNull()
    expect(formatUpdated('soon')).toBeNull()
  })
})
