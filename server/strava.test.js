import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { deleteStravaRides, refreshTokenRejected, connectStrava } = require('./strava.cjs')

// A fake service-key client that records deletes: table + every eq() filter.
function deletesDb({ fail } = {}) {
  const deletes = []
  return {
    deletes,
    from: table => ({
      delete: () => {
        const d = { table, eq: {} }
        deletes.push(d)
        const q = {
          eq: (col, val) => { d.eq[col] = val; return q },
          then: (res, rej) => Promise.resolve({ error: fail === table ? { message: 'nope' } : null }).then(res, rej),
        }
        return q
      },
    }),
  }
}

describe('Strava terms (CIQ-40)', () => {
  it('deletes only this rider’s rides from Strava', async () => {
    const db = deletesDb()
    await deleteStravaRides(db, 'u1')
    expect(db.deletes).toEqual([{ table: 'activities', eq: { user_id: 'u1', source: 'strava' } }])
  })

  it('throws when the delete fails, so the tokens stay for a retry', async () => {
    await expect(deleteStravaRides(deletesDb({ fail: 'activities' }), 'u1')).rejects.toThrow(/Could not delete/)
  })

  it('does nothing without a rider', async () => {
    const db = deletesDb()
    await deleteStravaRides(db, null)
    expect(db.deletes).toEqual([])
  })

  it('reads a revoked refresh token, and nothing else, as revoked', () => {
    expect(refreshTokenRejected(JSON.stringify({ message: 'Bad Request', errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }] }))).toBe(true)
    expect(refreshTokenRejected(JSON.stringify({ message: 'Bad Request', errors: [{ resource: 'Application', field: 'client_secret', code: 'invalid' }] }))).toBe(false)
    expect(refreshTokenRejected('<html>bad gateway</html>')).toBe(false)
  })
})

describe('connecting (CIQ-140)', () => {
  it('refuses a connect without ride access before anything is saved', async () => {
    await expect(connectStrava('code', 'read')).rejects.toThrow(/activity access was not granted/)
  })
})

describe('indoor platforms through Strava (CIQ-172)', () => {
  const { mapActivity } = require('./strava.cjs')
  const rideLoad = () => ({ tss: 50, tssEstimated: true, intensityFactor: null })
  const base = { id: 9, start_date: '2026-12-01T18:00:00Z', start_date_local: '2026-12-01T12:00:00Z', moving_time: 3600 }
  const map = async a => mapActivity({ ...base, ...a }, 250, rideLoad, await import('../src/lib/indoorPlatforms.js'), await import('../src/lib/route.js'))

  it('names the platform from the upload\'s file name or device', async () => {
    expect((await map({ sport_type: 'VirtualRide', external_id: 'MyWhoosh_123.fit' })).device).toBe('MyWhoosh')
    expect((await map({ sport_type: 'VirtualRide', device_name: 'ROUVY' })).device).toBe('Rouvy')
  })

  it('keeps an outdoor ride\'s route from the summary line, never an indoor one (CIQ-336)', async () => {
    const line = { map: { summary_polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' } }
    expect((await map({ sport_type: 'Ride', ...line })).route).toBeTruthy()
    expect((await map({ sport_type: 'VirtualRide', ...line })).route).toBeNull()
    expect((await map({ sport_type: 'Run', ...line })).route).toBeNull()
  })

  it('reads the title only on an indoor ride', async () => {
    expect((await map({ sport_type: 'Ride', trainer: true, name: 'ROUVY - Alpe' })).device).toBe('Rouvy')
    expect((await map({ sport_type: 'Ride', name: 'Rouvy coffee ride' })).device).toBeNull()
    expect((await map({ sport_type: 'Ride', external_id: 'garmin_push_1' })).device).toBeNull()
  })
})
