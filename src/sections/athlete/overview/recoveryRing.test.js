import { describe, it, expect } from 'vitest'
import { recoveryRing, ringBand, weekRings, ringLegend, CHECK_IN_LABEL } from './recoveryRing'

describe('recoveryRing', () => {
  it('bands scores at 67 and 34', () => {
    expect([100, 67, 66, 34, 33, 0].map(ringBand)).toEqual(['good', 'good', 'medium', 'medium', 'bad', 'bad'])
  })
  it("shows the wearable's own score and names it", () => {
    expect(recoveryRing({ saved: { recovery: 52, source: 'whoop' } })).toMatchObject({ score: 52, band: 'medium', label: 'Whoop recovery', kind: 'wearable' })
    expect(recoveryRing({ saved: { recovery: 81, source: 'oura' } })).toMatchObject({ label: 'Oura readiness', band: 'good' })
    expect(recoveryRing({ saved: { recovery: 20, source: 'garmin' } })).toMatchObject({ label: 'Garmin watch recovery, worked out by CadenceIQ', band: 'bad' })
  })
  it("prefers today's live value, then the saved day, then the check-in", () => {
    expect(recoveryRing({ live: { recovery: 70, source: 'whoop' }, saved: { recovery: 40, source: 'whoop' } }).score).toBe(70)
    expect(recoveryRing({ live: { recovery: null }, saved: { recovery: 40, source: 'whoop' }, checkIn: 90 }).score).toBe(40)
    expect(recoveryRing({ saved: { hrv: 60, source: 'apple' }, checkIn: 55 })).toMatchObject({ score: 55, label: CHECK_IN_LABEL, kind: 'checkin' })
  })
  it('is an empty ring with nothing to show', () => {
    expect(recoveryRing({})).toMatchObject({ score: null, band: null, kind: 'none' })
  })
  it('rounds and keeps scores inside 0–100', () => {
    expect(recoveryRing({ saved: { recovery: 52.6, source: 'whoop' } }).score).toBe(53)
    expect(recoveryRing({ saved: { recovery: 140, source: 'whoop' } }).score).toBe(100)
  })
})

describe('weekRings', () => {
  it("gives each date its ring and uses live values only for today", () => {
    const r = weekRings({
      dates: ['2026-12-21', '2026-12-22', '2026-12-23'], today: '2026-12-22',
      recoveries: { '2026-12-21': { recovery: 44, source: 'whoop' } },
      live: { recovery: 52, source: 'whoop' },
    })
    expect(r['2026-12-21'].score).toBe(44)
    expect(r['2026-12-22'].score).toBe(52)
    expect(r['2026-12-23'].kind).toBe('none')
    expect(ringLegend(r)).toBe('Whoop recovery')
    expect(ringLegend({ a: { kind: 'none' } })).toBe(null)
  })
})
