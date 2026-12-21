import { describe, it, expect } from 'vitest'
import { bikeFor, assignRides, ridesByBike, bikeLinked, isIndoor } from './rideBikes'

const road = { id: 'road', stravaGearId: 'b1', defaultOutdoor: true, purchasedOn: '2025-01-01' }
const trainer = { id: 'tt', stravaGearId: null, defaultIndoor: true, purchasedOn: '' }
const gravel = { id: 'gravel', stravaGearId: 'b2' }
const bikes = [road, trainer, gravel]

const row = (over = {}) => ({
  source: 'garmin', external_id: '1', sport: 'cycling', sport_type: 'road_biking', date: '2026-12-01',
  start_time: '2026-12-01T12:00:00Z', moving_time_s: 3600, distance_m: 32000, trainer: false, ...over,
})

describe('bikeFor', () => {
  it('uses the bike picked for the ride first', () => {
    expect(bikeFor([row({ bike_id: 'gravel', gear_external_id: 'b1' })], bikes)).toEqual({ bikeId: 'gravel', how: 'chosen' })
  })

  it('then the bike linked to its Strava gear', () => {
    expect(bikeFor([row({ gear_external_id: 'b2' })], bikes)).toEqual({ bikeId: 'gravel', how: 'strava' })
  })

  it('counts a ride on Strava gear no bike is linked to on no bike', () => {
    expect(bikeFor([row({ gear_external_id: 'b9' })], bikes)).toBeNull()
  })

  it('falls back to the default bike for outdoor and indoor rides', () => {
    expect(bikeFor([row()], bikes)).toEqual({ bikeId: 'road', how: 'default' })
    expect(bikeFor([row({ trainer: true })], bikes)).toEqual({ bikeId: 'tt', how: 'default' })
    expect(bikeFor([row({ source: 'zwift', sport_type: 'virtual_ride', trainer: null })], bikes)).toEqual({ bikeId: 'tt', how: 'default' })
  })

  it("doesn't put a ride on a default bike bought later or retired before it", () => {
    expect(bikeFor([row({ date: '2024-06-01' })], bikes)).toBeNull()
    expect(bikeFor([row()], [{ ...road, retiredOn: '2026-11-01' }])).toBeNull()
  })

  it('leaves runs and non-cycling workouts off every bike', () => {
    expect(bikeFor([row({ sport: 'running', sport_type: 'running' })], bikes)).toBeNull()
    expect(bikeFor([row({ source: 'whoop', sport: 'other', sport_type: 'functional_fitness' })], bikes)).toBeNull()
  })

  it('ignores a picked bike that no longer exists', () => {
    expect(bikeFor([row({ bike_id: 'gone' })], bikes)).toEqual({ bikeId: 'road', how: 'default' })
  })
})

describe('assignRides', () => {
  it('counts a Garmin ride and its Strava copy once, on the Strava gear bike', () => {
    const rows = [
      row({ avg_power: 200 }),
      row({ source: 'strava', external_id: '99', start_time: '2026-12-01T12:01:00Z', distance_m: 32500, gear_external_id: 'b2' }),
    ]
    const out = assignRides(rows, bikes)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ source: 'garmin', bikeId: 'gravel', how: 'strava', distance_m: 32500, copies: ['garmin_1', 'strava_99'] })
  })

  it('a bike picked on either copy wins', () => {
    const rows = [row({ avg_power: 200 }), row({ source: 'strava', external_id: '99', gear_external_id: 'b2', bike_id: 'road' })]
    expect(assignRides(rows, bikes)[0]).toMatchObject({ bikeId: 'road', how: 'chosen' })
  })

  it('groups miles per bike for component wear', () => {
    const out = ridesByBike(assignRides([row(), row({ external_id: '2', date: '2026-12-02', start_time: '2026-12-02T12:00:00Z', trainer: true, distance_m: 16093.44 })], bikes))
    expect(Object.keys(out).sort()).toEqual(['road', 'tt'])
    expect(out.tt[0]).toMatchObject({ date: '2026-12-02', indoor: true })
    expect(out.tt[0].miles).toBeCloseTo(10)
  })
})

describe('helpers', () => {
  it('a bike is linked by Strava gear or as a default', () => {
    expect(bikeLinked(road)).toBe(true)
    expect(bikeLinked(trainer)).toBe(true)
    expect(bikeLinked({ id: 'x' })).toBe(false)
  })

  it('knows indoor rides', () => {
    expect(isIndoor({ trainer: true })).toBe(true)
    expect(isIndoor({ source: 'zwift' })).toBe(true)
    expect(isIndoor({ sport_type: 'road_biking', trainer: false })).toBe(false)
  })
})
