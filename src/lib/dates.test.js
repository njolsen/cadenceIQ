import { describe, it, expect } from 'vitest'
import { toIsoDate } from './dates'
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
