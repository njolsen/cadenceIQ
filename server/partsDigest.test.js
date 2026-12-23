import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { runPartsDigest, sendKey } = require('./partsDigest.cjs')
const { partsDigest } = require('./jobs/sync.cjs')

const NOW = Date.parse('2026-12-23T12:30:00Z')
const MI = 1609.344
const ON = 'rider-on', OFF = 'rider-off', FRESH = 'rider-fresh', SENT = 'rider-sent', BANNED = 'rider-banned'

// The service-key client: tables of rows, with the filters the code uses, and the auth admin API.
function fakeDb(tables, users, { failUpdate = false } = {}) {
  const updates = []
  const from = name => {
    const filters = []
    const q = {
      select: () => q, order: () => q,
      eq: (col, v) => { filters.push(r => r[col] === v); return q },
      is: (col, v) => { filters.push(r => (r[col] ?? null) === v); return q },
      or: () => q,
      range: (a, b) => Promise.resolve({ data: rows().slice(a, b + 1), error: null }),
      then: (res, rej) => Promise.resolve({ data: rows(), error: null }).then(res, rej),
      update: patch => ({ eq: (col, v) => { updates.push({ name, patch, [col]: v }); return Promise.resolve({ error: failUpdate ? { message: 'no' } : null }) } }),
    }
    const rows = () => (tables[name] ?? []).filter(r => filters.every(f => f(r)))
    return q
  }
  return {
    from, updates,
    auth: { admin: { getUserById: async id => ({ data: { user: users[id] ?? null }, error: users[id] ? null : { message: 'gone' } }) } },
  }
}

const bike = id => ({ id, user_id: id, name: 'Road bike', category: 'road', purchased_on: '2024-01-01', base_distance_m: 0, retired_on: null })
// A chain worn past its limit (already at install), on each rider's bike.
const chain = id => ({ id: `c-${id}`, user_id: id, bike_id: id, name: 'Chain', installed_on: '2024-01-01', installed_with_bike: false, base_distance_m: 2700 * MI, limit_m: 2500 * MI, retired_on: null })

function setup(opts) {
  const ids = [ON, FRESH, SENT, BANNED]
  const tables = {
    profiles: [
      { id: ON, units: 'imperial', parts_digest: true, parts_digest_sent_at: null },
      { id: OFF, units: 'imperial', parts_digest: false, parts_digest_sent_at: null },
      { id: FRESH, units: 'imperial', parts_digest: true, parts_digest_sent_at: null },
      { id: SENT, units: 'metric', parts_digest: true, parts_digest_sent_at: new Date(NOW - 2 * 86400000).toISOString() },
      { id: BANNED, units: 'imperial', parts_digest: true, parts_digest_sent_at: null },
    ],
    bikes: [...ids, OFF].map(bike),
    // FRESH's chain is new: nothing to say.
    components: [...[ON, SENT, BANNED, OFF].map(chain), { ...chain(FRESH), base_distance_m: 0 }],
    activities: [],
  }
  const users = {
    [ON]: { id: ON, email: 'on@example.test' },
    [OFF]: { id: OFF, email: 'off@example.test' },
    [FRESH]: { id: FRESH, email: 'fresh@example.test' },
    [SENT]: { id: SENT, email: 'sent@example.test' },
    [BANNED]: { id: BANNED, email: 'banned@example.test', banned_until: '2999-01-01T00:00:00Z' },
  }
  return fakeDb(tables, users, opts)
}

describe('runPartsDigest', () => {
  it('is off without a Resend key', async () => {
    expect(await runPartsDigest({ db: setup(), now: NOW, env: {} })).toEqual({ off: true })
  })

  it('emails only riders who turned it on, have a worn part, were not emailed this week and are not removed', async () => {
    const db = setup()
    const sent = []
    const r = await runPartsDigest({ db, now: NOW, env: { APP_URL: 'https://x.test/' }, send: async m => { sent.push(m) } })
    expect(r).toEqual({ sent: 1, skipped: 3, failed: 0 })
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe('on@example.test')
    expect(sent[0].subject).toBe('1 part to replace now')
    expect(sent[0].text).toContain('Chain on Road bike: 2,700 of 2,500 mi (replace now)')
    expect(sent[0].text).toContain('https://x.test/equipment')
    expect(sent[0].key).toBe(sendKey(ON, '2026-12-23'))
    expect(sent[0].key).not.toContain(ON) // the idempotency key carries no rider id
    // One-click unsubscribe (CIQ-254): a link in the email and RFC 8058 headers, no rider id in clear.
    expect(sent[0].text).toMatch(/Or stop it with one click: https:\/\/x\.test\/unsubscribe#[\w.-]+/)
    expect(sent[0].headers['List-Unsubscribe']).toMatch(/^<https:\/\/x\.test\/api\/email\/unsubscribe\?t=[\w.-]+>$/)
    expect(sent[0].headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(JSON.stringify(sent[0])).not.toContain(ON)
    expect(db.updates).toEqual([{ name: 'profiles', patch: { parts_digest_sent_at: new Date(NOW).toISOString() }, id: ON }])
  })

  it('counts a failed send and saves nothing, so the next night tries again', async () => {
    const db = setup()
    const r = await runPartsDigest({ db, now: NOW, env: {}, send: async () => { throw new Error('Resend 500') } })
    expect(r).toEqual({ sent: 0, skipped: 3, failed: 1 })
    expect(db.updates).toEqual([])
  })

  it('the nightly step logs outcomes only and fails the run when the setting can not be read', async () => {
    expect(await partsDigest({}, async () => ({ off: true }))).toBe(0)
    expect(await partsDigest({}, async () => ({ sent: 2, skipped: 0, failed: 0 }))).toBe(0)
    expect(await partsDigest({}, async () => { throw new Error('Could not read the parts email setting') })).toBe(1)
  })
})
