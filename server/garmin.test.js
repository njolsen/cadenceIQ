import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'
import crypto from 'crypto'
import process from 'process'

const require = createRequire(import.meta.url)
const express = require('express')
const garmin = require('./garmin.cjs')
const { pkceVerifier, createState, takeState } = require('./oauthState.cjs')
const { handlePush, pushRouter, pushKey, pushUrls, realDeps } = require('./garminPush.cjs')
const { rideLoad } = await import('../src/lib/tss.js')
const { healthColumns, healthRows, saveHealthDays, canExportHealth } = require('./garminHealth.cjs')

describe('Garmin OAuth 2.0 PKCE (CIQ-39)', () => {
  it('derives a 43-character verifier from the login nonce, and its S256 challenge', () => {
    const { state, nonce } = createState('garmin', 'u1')
    const verifier = pkceVerifier(nonce)
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(pkceVerifier(nonce)).toBe(verifier) // the callback rebuilds the same one
    expect(pkceVerifier('another')).not.toBe(verifier)
    expect(garmin.challengeFor(verifier)).toBe(crypto.createHash('sha256').update(verifier).digest('base64url'))
    expect(takeState('garmin', state, nonce)).toEqual({ userId: 'u1', nonce })
  })

  it('builds the consent link with the challenge, never the verifier or the secret', () => {
    const saved = { ...process.env }
    process.env.GARMIN_CLIENT_ID = 'cid'
    process.env.GARMIN_CLIENT_SECRET = 'top-secret'
    try {
      const { state, nonce } = createState('garmin', 'u1')
      const url = new URL(garmin.getAuthUrl(state, nonce))
      expect(url.origin + url.pathname).toBe('https://connect.garmin.com/oauth2Confirm')
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        response_type: 'code', client_id: 'cid', code_challenge_method: 'S256', state,
        code_challenge: garmin.challengeFor(pkceVerifier(nonce)),
      })
      expect(url.toString()).not.toContain('top-secret')
      expect(url.toString()).not.toContain(pkceVerifier(nonce))
    } finally {
      process.env = saved
    }
  })

  it('refuses to build a link without the app credentials', () => {
    const saved = { ...process.env }
    delete process.env.GARMIN_CLIENT_ID
    try {
      expect(() => garmin.getAuthUrl('s', 'n')).toThrow(/GARMIN_CLIENT_ID/)
    } finally {
      process.env = saved
    }
  })

  it('expires tokens 10 minutes early, and keeps the old refresh token if none came back', () => {
    const t = garmin.tokensFrom({ access_token: 'a', expires_in: 86400 }, 'old', 1000)
    expect(t).toEqual({ accessToken: 'a', refreshToken: 'old', expiresAt: 1000 + (86400 - 600) * 1000 })
    expect(garmin.tokensFrom({ access_token: 'b', refresh_token: 'new', expires_in: 86400 }, 'old').refreshToken).toBe('new')
  })

  it('reads activity sharing from the saved permissions', () => {
    expect(garmin.canExportActivities({ profile: { permissions: ['ACTIVITY_EXPORT', 'HEALTH_EXPORT'] } })).toBe(true)
    expect(garmin.canExportActivities({ profile: { permissions: ['HEALTH_EXPORT'] } })).toBe(false)
    expect(garmin.canExportActivities(null)).toBe(false)
  })
})

describe('Garmin activities', () => {
  const summary = {
    userId: 'g1', summaryId: '123', activityId: 123, activityName: 'Morning Ride', activityType: 'ROAD_BIKING',
    startTimeInSeconds: 1765530000, startTimeOffsetInSeconds: -18000, durationInSeconds: 3600,
    distanceInMeters: 30000, totalElevationGainInMeters: 300, averageHeartRateInBeatsPerMinute: 140.4,
    maxHeartRateInBeatsPerMinute: 170, averageBikeCadenceInRoundsPerMinute: 88, activeKilocalories: 700,
    deviceName: 'Edge 840',
  }

  it('maps a summary to a ride on the rider\'s local date, with the device for attribution', () => {
    const a = garmin.mapActivity(summary, { ftp: 250, rideLoad })
    expect(a).toMatchObject({
      id: 'garmin_123', external_id: '123', source: 'garmin', name: 'Morning Ride', sport: 'cycling',
      sport_type: 'road_biking', moving_time_s: 3600, distance_m: 30000, heart_rate: 140, max_hr: 170,
      cadence: 88, calories: 700, device: 'Edge 840', trainer: false, tss_estimated: true,
    })
    // 1765530000 = 2025-12-12T09:00:00Z; −5 h is still the 12th
    expect(a.date).toBe(new Date((1765530000 - 18000) * 1000).toISOString().substring(0, 10))
    expect(a.start_time).toBe(new Date(1765530000 * 1000).toISOString())
  })

  it('scores a ride with power samples from its normalized power', () => {
    const samples = Array.from({ length: 3601 }, (_, i) => ({ startTimeInSeconds: 1765530000 + i, powerInWatts: 250 }))
    const a = garmin.mapActivity({ ...summary, activityType: 'INDOOR_CYCLING' }, { samples, ftp: 250, rideLoad })
    expect(a).toMatchObject({ normalized_power: 250, avg_power: 250, tss_estimated: false, trainer: true })
    expect(a.est_tss).toBeCloseTo(100, 0)
  })

  it('fills gaps between smart-recording samples, but not long pauses', () => {
    const samples = [
      { startTimeInSeconds: 0, powerInWatts: 200 },
      { startTimeInSeconds: 40, powerInWatts: 300 }, // 40 s gap → held 10 s only
      { startTimeInSeconds: 80, powerInWatts: 300 },
    ]
    expect(garmin.normalizedPower(samples)).toEqual({ np: 0, avg: 0 }) // under 30 s of riding
    const steady = Array.from({ length: 100 }, (_, i) => ({ startTimeInSeconds: i * 5, powerInWatts: 200 }))
    expect(garmin.normalizedPower(steady)).toEqual({ np: 200, avg: 200 })
  })

  it('skips an item with no id or start, and maps details pushes too', async () => {
    expect(garmin.mapActivity({ activityType: 'CYCLING' }, { rideLoad })).toBeNull()
    const list = await garmin.activitiesFromPush([{ activityId: 9, summary: { ...summary, activityId: undefined } }, { foo: 1 }], 250)
    expect(list.map(a => a.external_id)).toEqual(['9'])
  })

  // CIQ-146: a details push keeps the ride's best efforts; a summary push has none to keep.
  it('keeps best efforts from a details push, none from a summary', async () => {
    const samples = Array.from({ length: 1300 }, (_, i) => ({ startTimeInSeconds: 1765530000 + i, powerInWatts: i < 60 ? 400 : 250 }))
    const [details, plain] = await garmin.activitiesFromPush([{ activityId: 1, summary, samples }, { ...summary, activityId: 2 }], 250)
    expect(details.best_efforts).toMatchObject({ 60: 400, 1200: Math.round((60 * 400 + 1140 * 250) / 1200) })
    expect(details.best_efforts['480x2']).toHaveLength(2)
    expect(plain.best_efforts).toBeNull()
  })
})

// Fake deps: Garmin user g1 is rider u1; g2 is nobody.
function fakeDeps({ status = 200, canExport = true, canExportHealth = true } = {}) {
  const log = []
  return {
    log,
    riderFor: async g => (g === 'g1' ? 'u1' : null),
    canExport: async () => canExport,
    saveActivities: async (userId, items) => { log.push(`save ${userId} ${items.length}`); return items.length },
    status: async userId => { log.push(`ask ${userId}`); return status },
    forget: async userId => { log.push(`forget ${userId}`) },
    refreshPermissions: async userId => { log.push(`permissions ${userId}`) },
    canExportHealth: async () => canExportHealth,
    saveHealth: async (userId, kind, items) => { log.push(`health ${kind} ${userId} ${items.length}`); return items.length },
  }
}

describe('Garmin pushes', () => {
  it('saves activities for a known rider who shares them, ignores unknown users', async () => {
    const deps = fakeDeps()
    const r = await handlePush('activities', { activities: [{ userId: 'g1' }, { userId: 'g1' }, { userId: 'g2' }] }, deps)
    expect(r.done).toEqual(['unknown rider', 'saved 2'])
    expect(deps.log).toEqual(['save u1 2'])
  })

  it('saves nothing when the rider turned activity sharing off', async () => {
    const deps = fakeDeps({ canExport: false })
    expect((await handlePush('activity-details', { activityDetails: [{ userId: 'g1' }] }, deps)).done).toEqual(['not shared'])
    expect(deps.log).toEqual([])
  })

  it('forgets a rider only when Garmin confirms the registration is gone', async () => {
    const forged = fakeDeps({ status: 200 })
    await handlePush('deregistrations', { deregistrations: [{ userId: 'g1' }] }, forged)
    expect(forged.log).toEqual(['ask u1'])
    const real = fakeDeps({ status: 401 })
    await handlePush('deregistrations', { deregistrations: [{ userId: 'g1' }] }, real)
    expect(real.log).toEqual(['ask u1', 'forget u1'])
  })

  it('re-reads permissions from Garmin instead of trusting the push', async () => {
    const deps = fakeDeps()
    await handlePush('permissions', { userPermissionsChange: [{ userId: 'g1', permissions: [] }] }, deps)
    expect(deps.log).toEqual(['permissions u1'])
  })

  it('ignores a body without the expected list', async () => {
    expect((await handlePush('activities', { nope: [] }, fakeDeps())).done).toEqual([])
    expect((await handlePush('activities', null, fakeDeps())).done).toEqual([])
  })
})

describe('Garmin push routes', () => {
  let server, base, deps
  const saved = { ...process.env }
  beforeEach(async () => {
    process.env.OAUTH_STATE_SECRET = 'x'.repeat(40)
    deps = fakeDeps()
    const app = express()
    app.use('/api/garmin/push', pushRouter({ deps }))
    await new Promise(r => { server = app.listen(0, r) })
    base = `http://127.0.0.1:${server.address().port}/api/garmin/push`
  })
  afterEach(() => { server.close(); process.env = saved })

  const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

  it('takes pushes only at the secret address', async () => {
    expect((await post(`/${pushKey()}/activities`, { activities: [{ userId: 'g1' }] })).status).toBe(200)
    expect(deps.log).toEqual(['save u1 1'])
    expect((await post('/wrong-key/activities', { activities: [{ userId: 'g1' }] })).status).toBe(404)
    expect((await post(`/${pushKey()}/nonsense`, {})).status).toBe(404)
    expect(deps.log).toEqual(['save u1 1'])
  })

  it('answers 500 when saving fails, so Garmin sends it again', async () => {
    deps.saveActivities = async () => { throw new Error('db down') }
    expect((await post(`/${pushKey()}/activities`, { activities: [{ userId: 'g1' }] })).status).toBe(500)
  })

  it('lists one address per data type, each holding the key', () => {
    const urls = pushUrls('https://example.test/')
    expect(Object.keys(urls)).toEqual(['activities', 'activity-details', 'deregistrations', 'permissions', 'dailies', 'sleeps', 'hrv'])
    for (const u of Object.values(urls)) expect(u).toMatch(new RegExp(`^https://example.test/api/garmin/push/${pushKey()}/`))
  })
})

// CIQ-146: saving pushed rides never blanks best efforts a details push kept.
describe('Garmin push saves (best efforts)', () => {
  it('saves rows with and without best efforts in separate upserts', async () => {
    const upserts = []
    const db = {
      from: table => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ftp: 250 } }) }) }),
        upsert: async rows => { upserts.push({ table, rows }); return { error: null } },
      }),
    }
    const samples = Array.from({ length: 400 }, (_, i) => ({ startTimeInSeconds: 1765530000 + i, powerInWatts: 300 }))
    const summary = { activityId: 1, activityType: 'ROAD_BIKING', startTimeInSeconds: 1765530000, durationInSeconds: 400 }
    const saved = await realDeps(db).saveActivities('u1', [{ activityId: 1, summary, samples }, { ...summary, activityId: 2 }])
    expect(saved).toBe(2)
    expect(upserts).toHaveLength(2)
    expect(upserts[0].rows.map(r => [r.external_id, r.best_efforts])).toEqual([['1', { 5: 300, 60: 300, 300: 300 }]])
    expect(upserts[1].rows.map(r => r.external_id)).toEqual(['2'])
    expect('best_efforts' in upserts[1].rows[0]).toBe(false)
  })
})

// CIQ-177: a Garmin watch as the wearable.
describe('Garmin watch health days', () => {
  const today = new Date('2026-12-23T15:00:00Z')

  it('maps a daily summary to resting heart rate and the day\'s calories', () => {
    expect(healthColumns('dailies', { calendarDate: '2026-12-22', restingHeartRateInBeatsPerMinute: 48, activeKilocalories: 820, bmrKilocalories: 1710 }, today))
      .toEqual({ date: '2026-12-22', resting_hr: 48, calories: 2530 })
  })

  it('maps a night\'s sleep to hours, efficiency and Garmin\'s sleep score', () => {
    expect(healthColumns('sleeps', { calendarDate: '2026-12-23', durationInSeconds: 27000, awakeDurationInSeconds: 1800, overallSleepScore: { value: 81 } }, today))
      .toEqual({ date: '2026-12-23', sleep_hours: 7.5, sleep_efficiency: 94, sleep_performance: 81 })
  })

  it('maps last night\'s HRV', () => {
    expect(healthColumns('hrv', { calendarDate: '2026-12-23', lastNightAvg: 62.4 }, today)).toEqual({ date: '2026-12-23', hrv_ms: 62 })
  })

  it('drops bad dates, naps, out-of-range values and empty summaries', () => {
    expect(healthColumns('hrv', { calendarDate: '23/12/2026', lastNightAvg: 60 }, today)).toBeNull()
    expect(healthColumns('hrv', { calendarDate: '2026-12-26', lastNightAvg: 60 }, today)).toBeNull() // future
    expect(healthColumns('hrv', { calendarDate: '2026-09-01', lastNightAvg: 60 }, today)).toBeNull() // too old
    expect(healthColumns('sleeps', { calendarDate: '2026-12-23', durationInSeconds: 1500 }, today)).toBeNull()
    expect(healthColumns('dailies', { calendarDate: '2026-12-23', restingHeartRateInBeatsPerMinute: 400 }, today)).toBeNull()
    expect(healthColumns('hrv', { calendarDate: '2026-12-23' }, today)).toBeNull()
    expect(healthColumns('stress', { calendarDate: '2026-12-23', lastNightAvg: 60 }, today)).toBeNull()
  })

  it('keeps one row per date, the later summary winning', () => {
    expect(healthRows('hrv', [{ calendarDate: '2026-12-23', lastNightAvg: 50 }, { calendarDate: '2026-12-23', lastNightAvg: 55 }, null], today))
      .toEqual([{ date: '2026-12-23', hrv_ms: 55 }])
  })

  it('upserts only the columns each row has, as source garmin', async () => {
    const upserts = []
    const db = { from: table => ({ upsert: async (rows, opts) => { upserts.push({ table, rows, opts }); return { error: null } } }) }
    const n = await saveHealthDays(db, 'u1', 'dailies', [
      { calendarDate: '2026-12-22', restingHeartRateInBeatsPerMinute: 48, activeKilocalories: 800, bmrKilocalories: 1700 },
      { calendarDate: '2026-12-23', restingHeartRateInBeatsPerMinute: 50 },
    ], { now: today })
    expect(n).toBe(2)
    expect(upserts).toHaveLength(2)
    expect(upserts.every(u => u.table === 'recovery_days' && u.opts.onConflict === 'user_id,date,source')).toBe(true)
    expect(upserts[1].rows).toEqual([{ date: '2026-12-23', resting_hr: 50, user_id: 'u1', source: 'garmin', updated_at: today.toISOString() }])
    expect('calories' in upserts[1].rows[0]).toBe(false)
  })

  it('saves health only for riders who share it with us', async () => {
    const deps = fakeDeps()
    expect((await handlePush('sleeps', { sleeps: [{ userId: 'g1' }, { userId: 'g2' }] }, deps)).done).toEqual(['unknown rider', 'saved 1'])
    expect(deps.log).toEqual(['health sleeps u1 1'])
    const off = fakeDeps({ canExportHealth: false })
    expect((await handlePush('hrv', { hrv: [{ userId: 'g1' }] }, off)).done).toEqual(['not shared'])
    expect(off.log).toEqual([])
  })

  it('reads the HEALTH_EXPORT permission', () => {
    expect(canExportHealth({ profile: { permissions: ['ACTIVITY_EXPORT', 'HEALTH_EXPORT'] } })).toBe(true)
    expect(canExportHealth({ profile: { permissions: ['ACTIVITY_EXPORT'] } })).toBe(false)
    expect(canExportHealth(null)).toBe(false)
  })
})
