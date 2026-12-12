import { describe, it, expect } from 'vitest'
import { weeklyVolume } from './weeklyVolume'

const today = new Date(2026, 11, 12, 9) // Saturday 12 Dec 2026
const ride = (date, est_tss, moving_time_s) => ({ date, est_tss, moving_time_s })

describe('weeklyVolume', () => {
  it('adds up each Monday-to-Sunday week from the rides’ own TSS and moving time', () => {
    const weeks = weeklyVolume([ride('2026-12-07', 100, 3600), ride('2026-12-12', 50.4, 5400), ride('2026-11-30', 80, 7200)], 14, today)
    expect(weeks.map(w => [w.week, w.tss, w.hours, w.rides])).toEqual([
      ['2026-11-23', 0, 0, 0], // the range starts Sun 29 Nov, in this week
      ['2026-11-30', 80, 2, 1],
      ['2026-12-07', 150, 2.5, 2],
    ])
  })

  it('keeps empty weeks and leaves out rides outside the range or without a date', () => {
    const weeks = weeklyVolume([ride('2026-10-01', 90, 3600), ride(null, 40, 60), ride('2026-12-08', null, 1800)], 28, today)
    expect(weeks).toHaveLength(5)
    expect(weeks.reduce((s, w) => s + w.rides, 0)).toBe(1)
    expect(weeks.at(-1)).toMatchObject({ week: '2026-12-07', tss: 0, hours: 0.5, rides: 1 })
  })
})
