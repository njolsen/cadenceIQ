import { describe, it, expect } from 'vitest'
import { healthDays, healthSummary, sourcesText } from './healthDays'

const day = (date, source, o = {}) => ({ date, source, recovery: null, hrv: null, rhr: null, sleep: null, strain: null, calories: null, ...o })

describe('healthDays', () => {
  it('keeps one source per date, the wearable first, oldest date first', () => {
    const out = healthDays([
      day('2026-12-02', 'manual', { recovery: 50 }),
      day('2026-12-02', 'whoop', { recovery: 70 }),
      day('2026-12-01', 'garmin', { recovery: 60 }),
      day('2026-12-01', 'manual', { recovery: 40 }),
    ])
    expect(out.map(d => [d.date, d.source, d.recovery])).toEqual([['2026-12-01', 'garmin', 60], ['2026-12-02', 'whoop', 70]])
  })
  it('never mixes fields from two sources', () => {
    const [d] = healthDays([day('2026-12-01', 'whoop', { recovery: 70 }), day('2026-12-01', 'garmin', { sleep: 8 })])
    expect(d.sleep).toBeNull()
  })
  it('the wearable the rider picked comes first (CIQ-166)', () => {
    const days = [day('2026-12-01', 'whoop', { recovery: 70 }), day('2026-12-01', 'oura', { recovery: 55 })]
    expect(healthDays(days)[0].source).toBe('whoop')
    expect(healthDays(days, 'oura')[0].source).toBe('oura')
    expect(healthDays([day('2026-12-01', 'whoop')], 'oura')[0].source).toBe('whoop')
  })
  it('Whoop before Apple Watch unless the rider picked Apple (CIQ-168)', () => {
    const days = [day('2026-12-01', 'apple', { hrv: 48 }), day('2026-12-01', 'whoop', { recovery: 70 })]
    expect(healthDays(days)[0].source).toBe('whoop')
    expect(healthDays(days, 'apple')[0].source).toBe('apple')
    expect(healthDays([day('2026-12-01', 'apple')])[0].source).toBe('apple')
  })
  it('handles nothing', () => {
    expect(healthDays(null)).toEqual([])
    expect(healthDays([{ source: 'whoop' }])).toEqual([])
  })
})

describe('healthSummary', () => {
  const days = [
    day('2026-11-01', 'whoop', { recovery: 10, hrv: 10 }),
    day('2026-12-01', 'whoop', { recovery: 70, hrv: 60, sleep: 7.5, strain: 12.3 }),
    day('2026-12-02', 'whoop', { recovery: 80, hrv: 71, strain: 14 }),
    day('2026-12-03', 'garmin', { sleep: null }),
  ]
  it('averages and finds the latest within the range', () => {
    const s = healthSummary(days, '2026-11-15')
    expect(s.days).toHaveLength(3)
    expect(s.latestRecovery.date).toBe('2026-12-02')
    expect(s.latestSleep).toMatchObject({ date: '2026-12-01', sleep: 7.5 })
    expect(s.avgHrv).toBe(66)
    expect(s.avgStrain).toBe(13.2)
    expect(s.sources).toEqual(['whoop', 'garmin'])
    expect(sourcesText(s.sources)).toBe('From Whoop and Garmin')
  })
  it('gives nulls with no days in the range', () => {
    expect(healthSummary(days, '2027-01-01')).toMatchObject({ days: [], latestRecovery: null, avgHrv: null, avgStrain: null, sources: [] })
    expect(sourcesText([])).toBeNull()
  })
})
