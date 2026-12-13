import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { getSegments, notableEfforts, isFresh, crownFor } = require('./stravaSegments.cjs')

const NOW = Date.parse('2026-12-13T12:00:00Z')
const HOUR = 3600 * 1000

const effort = (over = {}) => ({
  id: 1, name: 'Hill', elapsed_time: 300, hidden: false,
  segment: { id: 9, name: 'Hill', distance: 1200.4, average_grade: 5.1 },
  kom_rank: null, pr_rank: null, achievements: [], ...over,
})

// A fake service-key client for the one row the route reads and the update it writes.
function fakeDb(row) {
  const calls = { select: null, update: null }
  return {
    calls,
    from: () => ({
      select: () => {
        const eq = {}
        const q = {
          eq: (c, v) => { eq[c] = v; return q },
          maybeSingle: async () => { calls.select = eq; return { data: row, error: null } },
        }
        return q
      },
      update: patch => {
        const eq = {}
        calls.update = { patch, eq }
        const q = { eq: (c, v) => { eq[c] = v; return q }, then: (r, j) => Promise.resolve({ error: null }).then(r, j) }
        return q
      },
    }),
  }
}

const rider = { connected: true, userId: 'u1' }

describe('notableEfforts', () => {
  it('keeps only PRs, top 10s and Local Legends, best first', () => {
    const out = notableEfforts({
      achievement_count: 4, pr_count: 2,
      segment_efforts: [
        effort({ id: 1, name: 'Plain' }),
        effort({ id: 2, name: 'PR', pr_rank: 1 }),
        effort({ id: 3, name: 'Top', kom_rank: 4 }),
        effort({ id: 4, name: 'Third best', pr_rank: 3 }),
        effort({ id: 5, name: 'Eleventh', kom_rank: 11 }),
        effort({ id: 6, name: 'Hidden', pr_rank: 1, hidden: true }),
        effort({ id: 7, name: 'Legend', achievements: [{ type: 'segment_effort_count_leader', rank: 1 }] }),
      ],
    })
    expect(out.efforts.map(e => e.name)).toEqual(['Top', 'PR', 'Third best', 'Legend'])
    expect(out.efforts[0]).toMatchObject({ id: '3', segmentId: '9', komRank: 4, prRank: null, distanceM: 1200, grade: 5.1, elapsedS: 300 })
    expect(out.efforts[3].localLegend).toBe(true)
    expect(out).toMatchObject({ segmentCount: 7, achievementCount: 4, prCount: 2, more: 0 })
  })

  it('handles a ride with no segments', () => {
    expect(notableEfforts({})).toMatchObject({ efforts: [], segmentCount: 0, achievementCount: null })
  })
})

describe('isFresh', () => {
  const start = '2026-12-10T08:00:00Z'
  it('is final once fetched a day after the ride', () => {
    expect(isFresh({ fetchedAt: '2026-12-12T08:00:00Z' }, start, NOW)).toBe(true)
  })
  it('re-checks a fetch from the ride day after an hour', () => {
    expect(isFresh({ fetchedAt: '2026-12-10T10:00:00Z' }, start, NOW)).toBe(false)
    expect(isFresh({ fetchedAt: new Date(NOW - HOUR / 2).toISOString() }, new Date(NOW - 2 * HOUR).toISOString(), NOW)).toBe(true)
  })
  it('is never fresh without a fetch', () => {
    expect(isFresh(null, start, NOW)).toBe(false)
  })
})

describe('crownFor', () => {
  it('names a woman’s best overall a QOM', () => {
    expect(crownFor({ sex: 'F' })).toBe('QOM')
    expect(crownFor({ sex: 'M' })).toBe('KOM')
    expect(crownFor(null)).toBe(null)
  })
})

describe('getSegments', () => {
  const recent = { id: 'row1', start_time: new Date(NOW - 2 * 24 * HOUR).toISOString(), strava_extras: null }

  it('fetches once, saves on the rider’s Strava row and returns it', async () => {
    const db = fakeDb(recent)
    const asked = []
    const fetchJson = async (path, params) => {
      asked.push([path, params])
      return path === '/athlete' ? { sex: 'F' } : { segment_efforts: [effort({ kom_rank: 1 })] }
    }
    const out = await getSegments('123', { db, rider, fetchJson, now: NOW })
    expect(db.calls.select).toEqual({ user_id: 'u1', source: 'strava', external_id: '123' })
    expect(asked[0]).toEqual(['/activities/123', { include_all_efforts: false }])
    expect(out).toMatchObject({ status: 'ok', crown: 'QOM' })
    expect(out.efforts).toHaveLength(1)
    expect(db.calls.update.eq).toEqual({ id: 'row1', user_id: 'u1' })
    expect(db.calls.update.patch.strava_extras.fetchedAt).toBe(new Date(NOW).toISOString())
  })

  it('asks who the rider is only for a best overall', async () => {
    const asked = []
    const fetchJson = async path => { asked.push(path); return { segment_efforts: [effort({ pr_rank: 1 })] } }
    const out = await getSegments('123', { db: fakeDb(recent), rider, fetchJson, now: NOW })
    expect(asked).toEqual(['/activities/123'])
    expect(out.crown).toBe(null)
  })

  it('returns a final saved copy without calling Strava', async () => {
    const saved = { efforts: [], fetchedAt: new Date(NOW - 10 * HOUR).toISOString() }
    const row = { ...recent, strava_extras: saved }
    const out = await getSegments('123', { db: fakeDb(row), rider, fetchJson: () => { throw new Error('called') }, now: NOW })
    expect(out).toEqual({ status: 'ok', ...saved })
  })

  it('leaves rides older than 90 days alone', async () => {
    const row = { ...recent, start_time: '2026-08-01T08:00:00Z' }
    const out = await getSegments('123', { db: fakeDb(row), rider, fetchJson: () => { throw new Error('called') }, now: NOW })
    expect(out).toEqual({ status: 'old', days: 90 })
  })

  it('refuses a ride that isn’t one of the rider’s Strava rides', async () => {
    await expect(getSegments('123', { db: fakeDb(null), rider, fetchJson: async () => ({}), now: NOW }))
      .rejects.toMatchObject({ status: 404 })
  })

  it('never blocks on Strava’s rate limit or a ride gone at Strava', async () => {
    const fail = status => async () => { throw Object.assign(new Error('x'), { status }) }
    expect(await getSegments('1', { db: fakeDb(recent), rider, fetchJson: fail(429), now: NOW })).toEqual({ status: 'limited' })
    expect(await getSegments('1', { db: fakeDb(recent), rider, fetchJson: fail(404), now: NOW })).toEqual({ status: 'gone' })
    const stale = { efforts: [], fetchedAt: new Date(NOW - 2 * 24 * HOUR + HOUR).toISOString() }
    const out = await getSegments('1', { db: fakeDb({ ...recent, strava_extras: stale }), rider, fetchJson: fail(429), now: NOW })
    expect(out).toEqual({ status: 'ok', ...stale })
  })

  it('needs Strava connected', async () => {
    await expect(getSegments('1', { db: fakeDb(recent), rider: { connected: false }, now: NOW }))
      .rejects.toMatchObject({ status: 409 })
  })
})
