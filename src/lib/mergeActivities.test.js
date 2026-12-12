import { describe, it, expect } from 'vitest'
import { mergeActivities, sameRide } from './mergeActivities'

const T = s => `2026-12-01T${s}:00Z`
const zw = { id: 'zwift_a', source: 'zwift', date: '2026-12-01', start_time: T('12:00'), moving_time_s: 3600, avg_power: 220, heart_rate: 0, est_tss: 70, tss_estimated: false, cadence: 88 }
const ga = { id: 'garmin_1', source: 'garmin', date: '2026-12-01', start_time: T('11:58'), moving_time_s: 3700, avg_power: 0, heart_rate: 145, max_hr: 170, est_tss: 60, tss_estimated: true, elevation_ft: 900 }
const wh = { id: 'whoop_x', source: 'whoop', date: '2026-12-01', start_time: T('11:57'), moving_time_s: 3800, heart_rate: 144, strain: 12.3, calories: 700, est_tss: 63, tss_estimated: true }
const st = { id: 'strava_9', source: 'strava', date: '2026-12-01', start_time: T('11:59'), moving_time_s: 3650, avg_power: 215, est_tss: 68 }
const later = { id: 'zwift_b', source: 'zwift', date: '2026-12-01', start_time: T('18:00'), moving_time_s: 1800, avg_power: 180, est_tss: 25 }
const gym = { id: 'whoop_g', source: 'whoop', date: '2026-12-01', start_time: T('18:05'), moving_time_s: 600, heart_rate: 110, strain: 5, est_tss: 9 }

describe('mergeActivities', () => {
  it('folds one ride from three sources into one, keeping the power source', () => {
    const out = mergeActivities([wh, ga, zw])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'zwift_a', est_tss: 70, heart_rate: 145, max_hr: 170, strain: 12.3, calories: 700, elevation_ft: 900 })
    expect(out[0].sources).toEqual(['zwift', 'garmin', 'whoop'])
    expect(out[0].merged_ids).toEqual(['garmin_1', 'whoop_x'])
  })

  it('prefers Zwift over Strava when both have power', () => {
    expect(mergeActivities([st, zw])[0].id).toBe('zwift_a')
  })

  it('prefers the Garmin device ride over its Strava copy when both have power (CIQ-116)', () => {
    const gaPower = { ...ga, avg_power: 210, est_tss: 66, tss_estimated: false, device: 'Edge 840' }
    const out = mergeActivities([st, gaPower])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'garmin_1', device: 'Edge 840' })
    expect(out[0].sources).toEqual(['garmin', 'strava'])
  })

  it('prefers heart rate over strain-only when nothing has power', () => {
    const [r] = mergeActivities([wh, ga])
    expect(r.source).toBe('garmin')
    expect(r.strain).toBe(12.3)
  })

  it("doesn't swallow a short workout that only overlaps a little", () => {
    expect(mergeActivities([later, gym])).toHaveLength(2)
  })

  it('never merges same-source activities or ones without a start time', () => {
    const out = mergeActivities([zw, { ...ga, id: 'garmin_2', start_time: null }, { ...zw, id: 'zwift_c', start_time: T('12:01') }])
    expect(out).toHaveLength(3)
    expect(out.every(a => a.sources.length === 1)).toBe(true)
  })

  it('keeps starts more than 15 minutes apart separate', () => {
    expect(mergeActivities([zw, { ...ga, start_time: T('12:20') }])).toHaveLength(2)
  })

  it('counts training load once', () => {
    const out = mergeActivities([zw, ga, wh, st, later, gym])
    expect(out.reduce((s, a) => s + a.est_tss, 0)).toBe(70 + 25 + 9)
  })

  it('sameRide needs a big enough overlap', () => {
    expect(sameRide(zw, ga)).toBe(true)
    expect(sameRide(later, gym)).toBe(false)
  })
})
