import { describe, expect, it } from 'vitest'
import { rideRecords, wattsPerKg } from './rideRecords'

const ride = over => ({
  sport: 'cycling', source: 'zwift', name: 'Ride', date: '2026-12-01',
  moving_time_s: 3600, normalized_power: 200, distance_mi: 20, elevation_ft: 500, est_tss: 60, ...over,
})

describe('rideRecords', () => {
  it('finds whole-ride bests by duration band', () => {
    const rides = [
      ride({ name: 'Short hard', moving_time_s: 25 * 60, normalized_power: 320, date: '2026-12-02' }),
      ride({ name: 'Hour', moving_time_s: 3700, normalized_power: 260 }),
      ride({ name: 'Long', moving_time_s: 4 * 3600, normalized_power: 210, distance_mi: 70.4, elevation_ft: 4200, est_tss: 240, source: 'garmin', device: 'Edge 840' }),
    ]
    const { records, garmin } = rideRecords(rides)
    const by = Object.fromEntries(records.map(r => [r.key, r]))
    expect(by.np20).toMatchObject({ name: 'Short hard', text: '320 W', date: '2026-12-02' })
    expect(by.np60.name).toBe('Hour')
    expect(by.np120.name).toBe('Long')
    expect(by.distance.text).toBe('70.4 mi')
    expect(by.time.text).toBe('4 h 00 min')
    expect(by.climb.text).toBe('4,200 ft')
    expect(by.tss).toMatchObject({ text: '240 TSS', device: 'Edge 840' })
    expect(garmin).toBe(true)
  })

  it('uses the profile units', () => {
    const { records } = rideRecords([ride({ distance_mi: 10, elevation_ft: 1000 })], 'metric')
    const by = Object.fromEntries(records.map(r => [r.key, r]))
    expect(by.distance.text).toBe('16.1 km')
    expect(by.climb.text).toBe('305 m')
  })

  it('leaves out runs, rides without power and empty lists', () => {
    const { records } = rideRecords([ride({ sport: 'running', normalized_power: 400 }), ride({ normalized_power: 0, moving_time_s: 1500 })])
    expect(records.find(r => r.key === 'np20')).toBeUndefined()
    expect(rideRecords([]).records).toEqual([])
    expect(rideRecords(null).garmin).toBe(false)
  })

  it('marks an estimated training load', () => {
    const { records } = rideRecords([ride({ tss_estimated: true })])
    expect(records.find(r => r.key === 'tss').estimated).toBe(true)
  })
})

it('works out W/kg', () => {
  expect(wattsPerKg(300, 72)).toBe(4.17)
  expect(wattsPerKg(null, 72)).toBeNull()
  expect(wattsPerKg(300, 0)).toBeNull()
})
