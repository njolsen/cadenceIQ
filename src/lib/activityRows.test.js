import { describe, it, expect } from 'vitest'
import { activityRow, upsertBatches, stravaActivityRow, rowToActivity } from './activityRows'
import { rideLoad } from './tss'

const zw = {
  id: 'zwift_2026-12-01-12-00-00.fit', source: 'zwift', name: 'Watopia', sport: 'cycling', sport_type: 'virtual_ride', date: '2026-12-01',
  start_time: '2026-12-01T12:00:00.000Z', moving_time_s: 3600, distance_mi: 20.5, elevation_ft: 900, heart_rate: 140, max_hr: 170, cadence: 88,
  calories: 700, avg_power: 210, normalized_power: 225, est_tss: 56, tss_estimated: false, intensity_factor: 0.75,
}

describe('activityRow', () => {
  it('converts the API shape to a metric row, external id from the app id', () => {
    const row = activityRow('u1', zw)
    expect(row).toMatchObject({ user_id: 'u1', source: 'zwift', external_id: '2026-12-01-12-00-00.fit', distance_m: 32991.6, elevation_gain_m: 274.3, avg_hr: 140, tss: 56 })
  })

  it('stores zeros as missing and gives start-less activities a noon start', () => {
    const row = activityRow('u1', { id: 'whoop_abc', source: 'whoop', date: '2026-12-02', moving_time_s: 1800, strain: 9.3, heart_rate: 0 })
    expect(row).toMatchObject({ external_id: 'abc', start_time: '2026-12-02T12:00:00Z', strain: 9.3, avg_hr: null, tss_estimated: true })
  })

  it('stravaActivityRow keeps metres and the bike', () => {
    expect(stravaActivityRow('u1', { external_id: '1', date: '2026-12-03', start_time: 'x', distance_m: 1000.04, gear_id: 'b1' }))
      .toMatchObject({ source: 'strava', external_id: '1', distance_m: 1000, gear_external_id: 'b1' })
  })
})

describe('rowToActivity', () => {
  const row = activityRow('u1', zw)

  it('round-trips back to the API shape', () => {
    expect(rowToActivity(row, 300)).toMatchObject({ id: zw.id, distance_mi: 20.5, elevation_ft: 900, duration: '1h 0m', heart_rate: 140 })
  })

  it('scores at the current FTP with rideLoad', () => {
    const l = rideLoad({ seconds: 3600, normalizedPower: 225, avgPower: 210, ftp: 300 })
    expect(rowToActivity(row, 300)).toMatchObject({ est_tss: l.tss, tss_estimated: false, intensity_factor: l.intensityFactor })
    expect(rowToActivity(row, 250).est_tss).toBeGreaterThan(l.tss)
    expect(rowToActivity(row, null).tss_estimated).toBe(true)
  })

  it('reads numeric strain from Postgres strings', () => {
    expect(rowToActivity({ ...row, strain: '9.3' }, 300).strain).toBe(9.3)
  })
})

// CIQ-146: best efforts go to the row only when the ride has them, and come back checked.
describe('best efforts', () => {
  const ride = { source: 'zwift', external_id: '1', date: '2026-12-14', start_time: '2026-12-14T10:00:00Z', moving_time_s: 3600, sport: 'cycling' }
  it('are saved when the ride has them, and left out of the row otherwise', () => {
    expect(activityRow('u1', { ...ride, best_efforts: { 60: 400, 1200: 280 } }).best_efforts).toEqual({ 60: 400, 1200: 280 })
    expect('best_efforts' in activityRow('u1', ride)).toBe(false)
    expect('best_efforts' in activityRow('u1', { ...ride, best_efforts: { 60: -5 } })).toBe(false)
    expect('best_efforts' in stravaActivityRow('u1', ride)).toBe(false)
  })
  it('come back from a row checked', () => {
    expect(rowToActivity({ ...ride, best_efforts: { 60: 400.4, junk: 'x' } }, 250).best_efforts).toEqual({ 60: 400 })
    expect(rowToActivity(ride, 250).best_efforts).toBeNull()
  })
})

describe('rides without power, scored from heart rate (CIQ-243)', () => {
  const row = { source: 'garmin', external_id: '9', date: '2026-12-20', moving_time_s: 5400, avg_hr: 136, avg_power: null, normalized_power: null }
  it('uses the threshold heart rate when given, else the ride time', () => {
    const hr = rowToActivity(row, { ftp: 250, thresholdHr: 170 })
    expect(hr).toMatchObject({ est_tss: 96, tss_estimated: true, tss_method: 'hr' })
    expect(rowToActivity(row, 250)).toMatchObject({ tss_estimated: true, tss_method: 'time' })
    expect(rowToActivity({ ...row, avg_hr: null }, { ftp: 250, thresholdHr: 170 }).tss_method).toBe('time')
  })
  it('gives the same score as the shared formula', () => {
    const load = rideLoad({ seconds: 5400, avgHr: 136, thresholdHr: 170 })
    expect(rowToActivity(row, { ftp: null, thresholdHr: 170 }).est_tss).toBe(load.tss)
  })
})

describe('routes (CIQ-247)', () => {
  const ride = extra => ({ id: 'upload_1', source: 'upload', date: '2026-06-01', ...extra })

  it('keeps a route, never a Strava one', () => {
    expect(activityRow('u', ride({ route: 'abc' })).route).toBe('abc')
    expect('route' in activityRow('u', ride({ route: null }))).toBe(false)
    expect('route' in activityRow('u', ride({ source: 'strava', route: 'abc' }))).toBe(false)
  })

  it('upserts rows with and without one apart, so neither blanks the other', () => {
    const rows = [activityRow('u', ride({ route: 'abc' })), activityRow('u', ride({})), activityRow('u', ride({ route: 'def' }))]
    expect(upsertBatches(rows).map(g => g.length)).toEqual([2, 1])
  })
})
