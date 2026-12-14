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
