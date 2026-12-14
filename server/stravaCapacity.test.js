import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { athleteLimit, stravaCapacity, stravaWaiting } = require('./stravaCapacity.cjs')

// A fake service-key client answering a head count: table + filters seen, count given.
function countDb(counts, { fail } = {}) {
  const seen = []
  return {
    seen,
    from: table => {
      const q = { table, filters: [] }
      seen.push(q)
      const b = {
        select: (_cols, opts) => { q.head = opts?.head; return b },
        eq: (col, v) => { q.filters.push(`${col}=${v}`); return b },
        not: (col, op, v) => { q.filters.push(`${col} not ${op} ${v}`); return b },
        then: (ok, bad) => Promise.resolve(fail ? { count: null, error: { message: 'down' } } : { count: counts[table], error: null }).then(ok, bad),
      }
      return b
    },
  }
}

describe('Strava athlete limit (CIQ-140)', () => {
  it('reads STRAVA_ATHLETE_LIMIT only as a whole number above 0', () => {
    expect(athleteLimit({ STRAVA_ATHLETE_LIMIT: '1' })).toBe(1)
    expect(athleteLimit({ STRAVA_ATHLETE_LIMIT: '999' })).toBe(999)
    for (const v of [undefined, '', '0', '-1', '1.5', 'one']) expect(athleteLimit({ STRAVA_ATHLETE_LIMIT: v })).toBe(null)
  })

  it('counts Strava connections in integration_tokens, without reading the rows', async () => {
    const db = countDb({ integration_tokens: 1 })
    expect(await stravaCapacity(db, { STRAVA_ATHLETE_LIMIT: '1' })).toEqual({ limit: 1, used: 1, full: true })
    expect(db.seen).toEqual([{ table: 'integration_tokens', filters: ['provider=strava'], head: true }])
  })

  it('is full only when the limit is set and reached', async () => {
    expect(await stravaCapacity(countDb({ integration_tokens: 1 }), { STRAVA_ATHLETE_LIMIT: '2' })).toEqual({ limit: 2, used: 1, full: false })
    expect(await stravaCapacity(countDb({ integration_tokens: 3 }), { STRAVA_ATHLETE_LIMIT: '2' })).toEqual({ limit: 2, used: 3, full: true })
    expect(await stravaCapacity(countDb({ integration_tokens: 5 }), {})).toEqual({ limit: null, used: 5, full: false })
  })

  it('without the service key nothing is counted and nothing is full', async () => {
    expect(await stravaCapacity(null, { STRAVA_ATHLETE_LIMIT: '1' })).toEqual({ limit: 1, used: null, full: false })
    expect(await stravaWaiting(null)).toBe(null)
  })

  it('throws when the count fails (the status route then lets Connect show)', async () => {
    await expect(stravaCapacity(countDb({}, { fail: true }), { STRAVA_ATHLETE_LIMIT: '1' })).rejects.toThrow(/Couldn't count Strava connections/)
  })

  it('counts riders who asked to be told when it opens', async () => {
    const db = countDb({ profiles: 2 })
    expect(await stravaWaiting(db)).toBe(2)
    expect(db.seen[0].filters).toEqual(['onboarding->stravaWaitlistAt not is null'])
  })
})
