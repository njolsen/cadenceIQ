import { describe, it, expect } from 'vitest'
import { daysUntil, nextRace } from './races'

describe('daysUntil (CIQ-291)', () => {
  it('counts whole days, 0 on the day, negative when past', () => {
    expect(daysUntil('2026-12-30', '2026-12-25')).toBe(5)
    expect(daysUntil('2026-12-25', '2026-12-25')).toBe(0)
    expect(daysUntil('2026-12-24', '2026-12-25')).toBe(-1)
  })
  it('is not moved by a clock change in between', () => {
    expect(daysUntil('2027-03-15', '2027-03-10')).toBe(5) // US spring forward on Mar 14
    expect(daysUntil('2026-11-05', '2026-10-30')).toBe(6) // fall back on Nov 1
  })
  it('agrees with nextRace, which the calendar header uses', () => {
    const races = [{ id: 1, date: '2026-12-30' }]
    expect(nextRace(races, '2026-12-25').days).toBe(daysUntil('2026-12-30', '2026-12-25'))
  })
})
