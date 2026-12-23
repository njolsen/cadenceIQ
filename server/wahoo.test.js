import process from 'node:process'
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { mapWorkout, readFit, getAuthUrl, tokensFrom, wahooSince, SCOPES, RIDE_TYPES, INDOOR_TYPES } = require('./wahoo.cjs')

const rideLoad = ({ seconds, normalizedPower, avgPower, ftp }) => {
  const p = normalizedPower || avgPower
  if (p && ftp) { const i = p / ftp; return { tss: Math.round(seconds / 3600 * i * i * 100), intensityFactor: +i.toFixed(3), tssEstimated: false, tssMethod: 'power' } }
  return { tss: Math.round(seconds / 3600 * 50), intensityFactor: null, tssEstimated: true, tssMethod: 'time' }
}

// Field names as in Wahoo's Cloud API docs; decimals come as strings.
const workout = (over = {}, summary = {}) => ({
  id: 1001, starts: '2026-12-20T15:00:00.000Z', minutes: 62, name: 'Cycling', workout_type_id: 15,
  workout_summary: {
    id: 555, name: 'Saturday loop', ascent_accum: '412.5', cadence_avg: '88.4', calories_accum: '901.0', distance_accum: '40233.6',
    duration_active_accum: '3600.0', duration_total_accum: '3780.0', heart_rate_avg: '142.2', power_avg: '200.0', power_bike_np_last: '215.0',
    speed_avg: '11.2', time_zone: 'America/Chicago', file: { url: 'https://cdn.wahooligan.com/x.fit' }, ...summary,
  },
  ...over,
})

describe('Wahoo workouts → rides (CIQ-149)', () => {
  it('maps a road ride, scored at the rider\'s FTP, dated in its own time zone', () => {
    const r = mapWorkout(workout({ starts: '2026-12-21T03:30:00.000Z' }), { scoring: { ftp: 250 }, rideLoad })
    expect(r).toMatchObject({
      id: 'wahoo_555', external_id: '555', source: 'wahoo', name: 'Saturday loop', sport: 'cycling', sport_type: 'ride',
      date: '2026-12-20', moving_time_s: 3600, elapsed_time_s: 3780, distance_m: 40233.6, elevation_m: 412.5,
      calories: 901, cadence: 88, heart_rate: 142, avg_power: 200, normalized_power: 215, trainer: false, device: 'Wahoo',
      intensity_factor: 0.86, tss_estimated: false, tss_method: 'power',
    })
    expect(r.est_tss).toBe(74)
  })

  it('marks indoor rides as trainer rides, a virtual ride as virtual, with no route', () => {
    const fromFit = { route: 'abc', best_efforts: { '20m': 230 }, series: null, max_hr: 171 }
    const trainer = mapWorkout(workout({ workout_type_id: 61 }), { scoring: {}, rideLoad, fromFit })
    expect(trainer).toMatchObject({ trainer: true, sport_type: 'indoor_ride', route: null, best_efforts: { '20m': 230 }, max_hr: 171 })
    expect(mapWorkout(workout({ workout_type_id: 68 }), { scoring: {}, rideLoad })).toMatchObject({ trainer: true, sport_type: 'virtual_ride' })
  })

  it('keeps no route or GPS positions, even outdoors (Wahoo API Agreement)', () => {
    const series = { v: 1, t: [0, 1], power: [200, 210], lat: [40.1, 40.2], lon: [-75.1, -75.2] }
    const r = mapWorkout(workout(), { scoring: {}, rideLoad, fromFit: { route: 'abc', series } })
    expect(r.route).toBeNull()
    expect(r.series).toEqual({ v: 1, t: [0, 1], power: [200, 210] })
  })

  it('leaves out what isn\'t a finished ride', () => {
    expect(mapWorkout(workout({ workout_type_id: 1 }), { rideLoad })).toBeNull()          // running
    expect(mapWorkout(workout({ workout_type_id: 17 }), { rideLoad })).toBeNull()         // motorcycling
    expect(mapWorkout(workout({ workout_summary: null }), { rideLoad })).toBeNull()       // no summary yet
    expect(mapWorkout(workout({ starts: 'nope' }), { rideLoad })).toBeNull()
    expect(mapWorkout(workout({}, { duration_active_accum: '0' }), { rideLoad })).toBeNull()
    expect(RIDE_TYPES.has(17)).toBe(false)
    expect([...INDOOR_TYPES].every(t => RIDE_TYPES.has(t))).toBe(true)
  })

  it('drops readings out of range instead of keeping them', () => {
    const r = mapWorkout(workout({}, { power_avg: '9000', heart_rate_avg: 'abc', power_bike_np_last: null }), { scoring: { ftp: 250 }, rideLoad })
    expect(r).toMatchObject({ avg_power: 0, normalized_power: 0, heart_rate: 0, tss_method: 'time' })
  })

  it('reads a .fit file only from an https address, and gives up quietly', async () => {
    let called = 0
    const fake = async () => { called++; return { ok: false } }
    expect(await readFit('http://cdn.wahooligan.com/x.fit', {}, fake)).toBeNull()
    expect(await readFit(undefined, {}, fake)).toBeNull()
    expect(called).toBe(0)
    expect(await readFit('https://cdn.wahooligan.com/x.fit', {}, fake)).toBeNull()
    expect(called).toBe(1)
    const big = async () => ({ ok: true, headers: { get: () => String(50 * 1024 * 1024) }, arrayBuffer: async () => new ArrayBuffer(8) })
    expect(await readFit('https://cdn.wahooligan.com/x.fit', {}, big)).toBeNull()
    const junk = async () => ({ ok: true, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(20) })
    expect(await readFit('https://cdn.wahooligan.com/x.fit', {}, junk)).toBeNull()
  })
})

describe('Wahoo sign-in and tokens', () => {
  it('asks for user_read, workouts_read and offline_data only, once set up, with no secret in the address', () => {
    expect(SCOPES).toEqual(['user_read', 'workouts_read', 'offline_data'])
    const saved = { ...process.env }
    delete process.env.WAHOO_CLIENT_ID
    expect(() => getAuthUrl('s')).toThrow(/WAHOO_CLIENT_ID/)
    process.env.WAHOO_CLIENT_ID = 'id'; process.env.WAHOO_CLIENT_SECRET = 'secret'
    const url = new URL(getAuthUrl('state1'))
    expect(url.origin + url.pathname).toBe('https://api.wahooligan.com/oauth/authorize')
    expect(url.searchParams.get('scope')).toBe('user_read workouts_read offline_data')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('state')).toBe('state1')
    expect(url.toString()).not.toContain('secret')
    process.env = saved
  })

  it('refreshes a little before the 2 hours are up, and keeps the old refresh token if none came', () => {
    const t = tokensFrom({ access_token: 'a', expires_in: 7200 }, 'old', 0)
    expect(t).toEqual({ accessToken: 'a', refreshToken: 'old', expiresAt: (7200 - 120) * 1000 })
    expect(tokensFrom({ access_token: 'b', refresh_token: 'new' }, 'old', 0).refreshToken).toBe('new')
  })

  it('starts a few days before the newest saved Wahoo ride, else 90 days back', async () => {
    const db = newest => ({
      from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: newest ? [{ date: newest }] : [], error: null }) }) }) }) }) }),
    })
    const now = Date.parse('2026-12-23T12:00:00Z')
    expect(await wahooSince(db('2026-12-20'), 'u1', now)).toBe('2026-12-17')
    expect(await wahooSince(db(null), 'u1', now)).toBe('2026-09-24')
  })
})
