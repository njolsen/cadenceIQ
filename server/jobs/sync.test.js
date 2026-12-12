import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { failingConnections } = require('./sync.cjs')

// A fake service-key client: just sync_runs, filtered on started_at like the real query.
function fakeDb(runs) {
  return {
    from: () => ({
      select: () => ({
        gte: (_col, since) => Promise.resolve({ data: runs.filter(r => r.started_at >= since), error: null }),
      }),
    }),
  }
}
const run = (user_id, provider, status, day) => ({ user_id, provider, status, started_at: `2026-12-${String(day).padStart(2, '0')}T12:23:00.000Z` })
const NOW = new Date('2026-12-12T13:00:00Z').getTime()

describe('nightly sync alerts (CIQ-33)', () => {
  it('counts connections failing two runs or more in a row, per provider, still connected only', async () => {
    const runs = [
      run('a', 'strava', 'ok', 9), run('a', 'strava', 'error', 10), run('a', 'strava', 'error', 11), run('a', 'strava', 'error', 12),
      run('b', 'strava', 'error', 11), run('b', 'strava', 'error', 12),
      run('c', 'strava', 'ok', 11), run('c', 'strava', 'error', 12),                 // one bad night: no alert
      run('d', 'whoop', 'error', 11), run('d', 'whoop', 'error', 12),                // disconnected since
      run('e', 'whoop', 'error', 1), run('e', 'whoop', 'ok', 12),                    // recovered
    ]
    const connections = ['a', 'b', 'c'].map(u => ({ user_id: u, provider: 'strava' })).concat([{ user_id: 'e', provider: 'whoop' }])
    expect(await failingConnections(fakeDb(runs), connections, NOW)).toEqual({ strava: { connections: 2, nights: 3 } })
  })

  it('is quiet when every connection is fine', async () => {
    expect(await failingConnections(fakeDb([run('a', 'strava', 'ok', 12)]), [{ user_id: 'a', provider: 'strava' }], NOW)).toEqual({})
  })
})

describe('a rider who revoked CadenceIQ at Strava (CIQ-40)', () => {
  it('loses their Strava rides and tokens, and the run is recorded as failed', async () => {
    const { forgetStrava } = require('./sync.cjs')
    const deletes = []
    const db = {
      from: table => ({
        delete: () => {
          const d = { table, eq: {} }
          deletes.push(d)
          const q = { eq: (c, v) => { d.eq[c] = v; return q }, then: (res, rej) => Promise.resolve({ error: null }).then(res, rej) }
          return q
        },
      }),
    }
    await expect(forgetStrava(db, 'u1')).rejects.toThrow(/revoked/)
    expect(deletes).toEqual([
      { table: 'activities', eq: { user_id: 'u1', source: 'strava' } },
      { table: 'integration_tokens', eq: { user_id: 'u1', provider: 'strava' } },
    ])
  })
})
