import { describe, it, expect } from 'vitest'
import { monthsAround } from './calendarData'

describe('the calendar\u2019s months (CIQ-134)', () => {
  it('runs 12 months either side of today\u2019s month and moves with today', () => {
    const dec = monthsAround('2026-12-31')
    expect(dec).toHaveLength(25)
    expect(dec[0]).toEqual({ year: 2025, month: 11, key: '2025-11' })
    expect(dec[12]).toEqual({ year: 2026, month: 11, key: '2026-11' })
    const jan = monthsAround('2027-01-01')
    expect(jan[12]).toEqual({ year: 2027, month: 0, key: '2027-0' })
    expect(jan.at(-1)).toEqual({ year: 2028, month: 0, key: '2028-0' })
  })
})
