import { describe, it, expect } from 'vitest'
import { toIsoDate, msUntilNextDay } from './dates'
import { tint } from './colors'

describe('toIsoDate', () => {
  it('uses the local calendar date, even late in the evening', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
    expect(toIsoDate(new Date(2026, 11, 31, 0, 5))).toBe('2026-12-31')
  })
})

describe('tint', () => {
  it('mixes any color with transparency', () => {
    expect(tint('var(--color-good)', 10)).toBe('color-mix(in srgb, var(--color-good) 10%, transparent)')
  })
})

describe('msUntilNextDay (CIQ-134)', () => {
  it('runs to just after the next local midnight', () => {
    expect(msUntilNextDay(new Date(2026, 11, 17, 23, 59, 30))).toBe(31000)
    expect(msUntilNextDay(new Date(2026, 11, 17, 0, 0, 0))).toBe(24 * 3600 * 1000 + 1000)
    expect(msUntilNextDay(new Date(2026, 11, 31, 23, 59, 59, 500))).toBe(1500)
  })
})
