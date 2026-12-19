import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'
import process from 'process'

const require = createRequire(import.meta.url)
const express = require('express')
const { adminRouter } = require('./admin.cjs')

const OWNER = 'owner-id'
const FUTURE = '2126-01-01T00:00:00Z'

// A fake service-key client: auth admin API + the three tables the router reads or writes.
function fakeDb(users, extra = {}) {
  const calls = []
  let settings = null
  const settingsTable = {
    select: () => settingsTable,
    maybeSingle: () => Promise.resolve({ data: settings, error: null }),
    upsert: row => { settings = row; calls.push(`settings ${row.signup_mode} ${row.max_riders}`); return Promise.resolve({ error: null }) },
  }
  const admins = [{ user_id: OWNER }]
  const table = name => {
    const q = { filters: [], op: 'select' }
    if (name === 'app_settings') return settingsTable
    const rows = () => (extra[name] ?? (name === 'app_admins' ? admins : name === 'coach_usage' ? [{ job: 'chat', cost_usd: '0.125', cache_read_tokens: 900 }, { job: 'story', cost_usd: '0.2' }] : name === 'profiles' ? users.map(u => ({ id: u.id, first_name: u.first ?? null, last_name: null })) : []))
    const run = () => {
      let r = rows()
      for (const [col, vals] of q.filters) r = r.filter(x => vals.includes(x[col]))
      return r
    }
    const builder = {
      select: () => builder,
      eq: (col, v) => { q.filters.push([col, [v]]); return builder },
      lte: () => builder,
      upsert: (rows, opts) => { for (const row of [].concat(rows)) calls.push(`upsert ${name} ${row.user_id} ${row.tier}${row.source === 'thanks' ? ' thanks ' + row.starts_at : ''} ${row.ends_at}${opts?.ignoreDuplicates ? ' keep' : ''}`); return Promise.resolve({ error: null }) },
      in: (col, v) => { q.filters.push([col, v]); return builder },
      not: () => builder,
      gte: () => builder,
      order: () => builder,
      limit: () => builder,
      delete: () => { q.op = 'delete'; return builder },
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      then: (ok, bad) => {
        if (q.op === 'delete') { calls.push(`delete ${name} ${q.filters.map(f => f[1][0]).join(' ')}`); return Promise.resolve({ error: null }).then(ok, bad) }
        return Promise.resolve({ data: run(), count: run().length, error: null }).then(ok, bad)
      },
    }
    return builder
  }
  return {
    calls,
    from: table,
    auth: {
      admin: {
        listUsers: async () => ({ data: { users }, error: null }),
        inviteUserByEmail: async (email, opts) => { calls.push(`invite ${email} ${opts.redirectTo}`); return { data: { user: { id: `new-${email}` } }, error: null } },
        generateLink: async ({ type, email }) => { calls.push(`link ${type} ${email}`); return { data: { user: { id: `new-${email}` }, properties: { action_link: 'https://example.test/verify?token=x' } }, error: null } },
        updateUserById: async (id, { ban_duration }) => { calls.push(`ban ${id} ${ban_duration}`); return { error: null } },
      },
    },
  }
}

let server, base, db, users, asUser
async function start() {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => { req.userId = asUser; next() })
  app.use('/api/admin', adminRouter({ frontendOrigin: 'https://app.test', getDb: () => db, env: {} }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/admin`
}
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

beforeEach(async () => {
  users = [
    { id: OWNER, email: 'owner@example.com', email_confirmed_at: '2026-12-01T00:00:00Z', first: 'Olive' },
    { id: 't1', email: 'a@example.com', invited_at: '2026-12-10T00:00:00Z', email_confirmed_at: '2026-12-10T01:00:00Z', last_sign_in_at: '2026-12-11T07:00:00Z', first: 'Ana' },
    { id: 't2', email: 'b@example.com', invited_at: '2026-12-11T00:00:00Z' },
    { id: 't3', email: 'c@example.com', invited_at: '2026-12-09T00:00:00Z', email_confirmed_at: '2026-12-09T01:00:00Z', banned_until: FUTURE },
  ]
  db = fakeDb(users)
  asUser = OWNER
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe('admin routes (CIQ-28)', () => {
  it('refuses anyone but an admin, and needs the service key', async () => {
    asUser = 't1'
    expect((await fetch(`${base}/testers`)).status).toBe(403)
    asUser = null
    expect((await fetch(`${base}/testers`)).status).toBe(401)
    asUser = OWNER
    db = null
    expect((await fetch(`${base}/testers`)).status).toBe(503)
  })

  it('lists testers with the owner first and who joined / was removed', async () => {
    const r = await (await fetch(`${base}/testers`)).json()
    expect(r.max).toBe(10)
    expect(r.testers.map(t => [t.id, t.admin, t.removed, Boolean(t.joinedAt), t.name])).toEqual([
      [OWNER, true, false, true, 'Olive'],
      ['t3', false, true, true, null],
      ['t1', false, false, true, 'Ana'],
      ['t2', false, false, false, null],
    ])
  })

  it('invites by email or returns a link, back to the app', async () => {
    expect(await (await post('/invite', { email: ' New@Example.com ', send: true })).json()).toEqual({ sent: true })
    expect(await (await post('/invite', { email: 'd@example.com', send: false })).json()).toEqual({ link: 'https://example.test/verify?token=x' })
    expect(db.calls).toEqual([
      'invite new@example.com https://app.test/athlete', 'upsert entitlements new-new@example.com base 2027-08-31T23:59:59Z keep',
      'upsert entitlements new-new@example.com base thanks 2027-08-31T23:59:59Z 2028-08-31T23:59:59Z keep',
      'link invite d@example.com', 'upsert entitlements new-d@example.com base 2027-08-31T23:59:59Z keep',
      'upsert entitlements new-d@example.com base thanks 2027-08-31T23:59:59Z 2028-08-31T23:59:59Z keep',
    ])
  })

  it('re-invites someone who never signed in, but not a member or a removed tester', async () => {
    expect((await post('/invite', { email: 'b@example.com', send: true })).status).toBe(200)
    expect((await post('/invite', { email: 'a@example.com', send: true })).status).toBe(409)
    expect((await post('/invite', { email: 'c@example.com', send: true })).status).toBe(409)
    expect((await post('/invite', { email: 'not-an-email', send: true })).status).toBe(400)
  })

  it('stops at the tester limit (removed testers and the owner don\'t count)', async () => {
    for (let i = 0; i < 8; i++) users.push({ id: `x${i}`, email: `x${i}@example.com`, invited_at: '2026-12-11T00:00:00Z' })
    const r = await post('/invite', { email: 'eleven@example.com', send: true })
    expect(r.status).toBe(409)
    expect((await r.json()).error).toMatch(/full \(10 riders\)/)
  })

  it('reads and saves the sign-up switch, and invites stop at its limit (CIQ-95)', async () => {
    expect(await (await fetch(`${base}/signup`)).json()).toEqual({ mode: 'waitlist', maxRiders: 10, riders: 2, captcha: false })
    expect((await post('/signup', { mode: 'everyone', maxRiders: 5 })).status).toBe(400)
    expect((await post('/signup', { mode: 'capped', maxRiders: 0 })).status).toBe(400)
    expect(await (await post('/signup', { mode: 'capped', maxRiders: 2 })).json()).toEqual({ mode: 'capped', maxRiders: 2, captcha: false })
    expect(db.calls).toEqual(['settings capped 2'])
    expect((await (await fetch(`${base}/testers`)).json()).max).toBe(2)
    expect((await post('/invite', { email: 'd@example.com', send: true })).status).toBe(409)
    expect((await post('/invite', { email: 'b@example.com', send: true })).status).toBe(200) // already counted
    asUser = 't1'
    expect((await post('/signup', { mode: 'open', maxRiders: 99 })).status).toBe(403)
  })

  it('removes a tester (ban + their app connections) and restores them; never the owner', async () => {
    expect((await post('/testers/t1/remove', {})).status).toBe(200)
    expect((await post('/testers/t1/restore', {})).status).toBe(200)
    expect((await post(`/testers/${OWNER}/remove`, {})).status).toBe(400)
    expect(db.calls).toEqual(['ban t1 876000h', 'delete integration_tokens t1', 'ban t1 none'])
  })
})

describe('the AI coach switch (CIQ-70)', () => {
  it('is off and $0 until the owner changes it, and checks what is saved', async () => {
    const got = await (await fetch(`${base}/coach`)).json()
    expect(got).toMatchObject({ enabled: false, dailyCap: 20, monthlyLimitUsd: 0, keySet: false, spentUsd: 0.33 })
    expect(got.models).toMatchObject({ story: { model: 'claude-haiku-5-5', effort: 'low' }, chat: { model: 'claude-sonnet-5-5', effort: 'low' } })
    expect(got.byJob.chat).toMatchObject({ calls: 1, costUsd: 0.125, cacheReadTokens: 900 })
    expect(got.byJob.story).toMatchObject({ calls: 1, costUsd: 0.2 })
    expect(got.byJob.review.calls).toBe(0)
    expect((await post('/coach', { enabled: 'yes', dailyCap: 5, monthlyLimitUsd: 5 })).status).toBe(400)
    expect((await post('/coach', { enabled: true, dailyCap: 1.5, monthlyLimitUsd: 5 })).status).toBe(400)
    expect((await post('/coach', { enabled: true, dailyCap: 5, monthlyLimitUsd: -1 })).status).toBe(400)
    expect(await (await post('/coach', { enabled: true, dailyCap: 5, monthlyLimitUsd: 2.5 })).json()).toEqual({ enabled: true, dailyCap: 5, monthlyLimitUsd: 2.5 })
    expect((await (await fetch(`${base}/coach`)).json())).toMatchObject({ enabled: true, dailyCap: 5, monthlyLimitUsd: 2.5 })
  })

  it('is for admins only', async () => {
    asUser = 't1'
    expect((await fetch(`${base}/coach`)).status).toBe(403)
    expect((await post('/coach', { enabled: true, dailyCap: 5, monthlyLimitUsd: 5 })).status).toBe(403)
  })
})

describe('sync health (CIQ-33)', () => {
  const day = d => `2026-11-${String(d).padStart(2, '0')}T12:23:00Z` // weeks ago: stale by now
  it('lists connections failing two runs or more in a row, and when the job last ran', async () => {
    db = fakeDb(users, {
      sync_runs: [
        { user_id: 't1', provider: 'strava', status: 'ok', started_at: day(9) },
        { user_id: 't1', provider: 'strava', status: 'error', started_at: day(10), error: 'old' },
        { user_id: 't1', provider: 'strava', status: 'error', started_at: day(11), error: 'Strava 401' },
        { user_id: OWNER, provider: 'whoop', status: 'error', started_at: day(11), error: 'x' },
        { user_id: 't3', provider: 'whoop', status: 'error', started_at: day(10) },
        { user_id: 't3', provider: 'whoop', status: 'error', started_at: day(11) },
      ],
      integration_tokens: [{ user_id: 't1', provider: 'strava' }, { user_id: OWNER, provider: 'whoop' }],
    })
    const r = await (await fetch(`${base}/sync-health`)).json()
    expect(r.lastRunAt).toBe(day(11))
    expect(r.stale).toBe(true)
    expect(r.connections).toBe(2)
    expect(r.failing).toEqual([{ userId: 't1', provider: 'strava', nights: 2, lastError: 'Strava 401', lastRunAt: day(11), lastOkAt: day(9) }])
  })

  it('is for admins only', async () => {
    asUser = 't1'
    expect((await fetch(`${base}/sync-health`)).status).toBe(403)
  })
})

describe('Strava capacity (CIQ-140)', () => {
  it('shows Strava connections used / limit and riders waiting', async () => {
    db = fakeDb(users, { integration_tokens: [{ user_id: OWNER, provider: 'strava' }], profiles: [{ id: 't1' }] })
    const prev = process.env.STRAVA_ATHLETE_LIMIT
    process.env.STRAVA_ATHLETE_LIMIT = '1'
    try {
      expect(await (await fetch(`${base}/strava-capacity`)).json()).toEqual({ limit: 1, used: 1, full: true, waiting: 1 })
      asUser = 't1'
      expect((await fetch(`${base}/strava-capacity`)).status).toBe(403)
    } finally {
      if (prev === undefined) delete process.env.STRAVA_ATHLETE_LIMIT; else process.env.STRAVA_ATHLETE_LIMIT = prev
    }
  })

  describe('tiers (CIQ-159)', () => {
    it('lists each tester\'s tier, beta grant and involvement, without reading their data', async () => {
      const recent = new Date(Date.now() - 2 * 86400000).toISOString()
      const day = recent.slice(0, 10)
      db = fakeDb(users, {
        entitlements: [{ user_id: 't1', tier: 'peak', source: 'beta', starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-08-31T23:59:59Z' }],
        schedule_days: [{ user_id: 't1', date: day }, { user_id: 't1', date: '2026-12-16' }],
        feedback: [{ user_id: 't1' }, { user_id: 't2' }],
      })
      const r = await (await fetch(`${base}/testers`)).json()
      const t1 = r.testers.find(t => t.id === 't1')
      expect(t1.tier).toMatchObject({ tier: 'peak', source: 'beta' })
      expect(t1.grant).toEqual({ tier: 'peak', endsOn: '2027-08-31' })
      expect(t1.activeDays).toBe(2)
      expect(t1.feedback).toBe(1)
      const t2 = r.testers.find(t => t.id === 't2')
      expect(t2.tier.tier).toBe('free')
      expect(t2.grant).toBe(null)
    })

    it('sets a tester\'s beta grant, or removes it for Free', async () => {
      expect((await post('/testers/t1/tier', { tier: 'peak', endsOn: '2027-06-30' })).status).toBe(200)
      expect((await post('/testers/t2/tier', { tier: 'free' })).status).toBe(200)
      expect(db.calls).toEqual(['upsert entitlements t1 peak 2027-06-30T23:59:59Z', 'delete entitlements t2 beta'])
    })

    it('refuses a bad tier or date, the owner, and an unknown id', async () => {
      expect((await post('/testers/t1/tier', { tier: 'gold', endsOn: '2027-06-30' })).status).toBe(400)
      expect((await post('/testers/t1/tier', { tier: 'base', endsOn: '2020-01-01' })).status).toBe(400)
      expect((await post('/testers/t1/tier', { tier: 'base', endsOn: '2099-01-01' })).status).toBe(400)
      expect((await post('/testers/t1/tier', { tier: 'base' })).status).toBe(400)
      expect((await post(`/testers/${OWNER}/tier`, { tier: 'peak', endsOn: '2027-06-30' })).status).toBe(400)
      expect((await post('/testers/nobody/tier', { tier: 'peak', endsOn: '2027-06-30' })).status).toBe(404)
      expect(db.calls).toEqual([])
      asUser = 't1'
      expect((await post('/testers/t1/tier', { tier: 'peak', endsOn: '2027-06-30' })).status).toBe(403)
    })
  })
})

describe('beta grants (CIQ-159, CIQ-197)', () => {
  const { grantBeta } = require('./riders.cjs')
  const fakeDb = () => {
    const calls = []
    return { calls, from: name => ({ upsert: (rows, opts) => { calls.push([name, [].concat(rows).map(r => r.source).join('+'), opts.ignoreDuplicates]); return Promise.resolve({ error: null }) } }) }
  }

  it('gives a new tester the beta grant and the thank-you year in one call, never overwriting', async () => {
    const db = fakeDb()
    await grantBeta(db, 'u1', Date.parse('2027-05-01T00:00:00Z'))
    expect(db.calls).toEqual([['entitlements', 'beta+thanks', true]])
  })

  it('gives nothing once the beta is over', async () => {
    const db = fakeDb()
    await grantBeta(db, 'u1', Date.parse('2027-09-01T00:00:00Z'))
    expect(db.calls).toEqual([])
  })
})
