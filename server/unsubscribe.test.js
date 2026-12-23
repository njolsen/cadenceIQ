import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
import { Buffer } from 'node:buffer'

const require = createRequire(import.meta.url)
const { makeUnsubToken, readUnsubToken, unsubscribe, unsubscribeRouter, TTL_MS } = require('./unsubscribe.cjs')

const ENV = { TOKEN_ENCRYPTION_KEY: 'ab'.repeat(32) }
const OTHER = { TOKEN_ENCRYPTION_KEY: 'cd'.repeat(32) }
const NOW = Date.parse('2026-12-23T12:00:00Z')
const RIDER = '11111111-2222-3333-4444-555555555555'

// The service-key client: one profiles table, with the filters the code uses.
function fakeDb(rows, { fail = false } = {}) {
  const updates = []
  return {
    updates,
    from: () => {
      const filters = []
      let patch = null
      const rowsNow = () => rows.filter(r => filters.every(f => f(r)))
      const q = {
        select: () => (patch ? Promise.resolve(apply()) : q),
        eq: (c, v) => { filters.push(r => r[c] === v); return q },
        maybeSingle: () => Promise.resolve(fail ? { data: null, error: { message: 'down' } } : { data: rowsNow()[0] ?? null, error: null }),
        update: p => { patch = p; return q },
      }
      const apply = () => {
        const hit = rowsNow()
        for (const r of hit) { Object.assign(r, patch, { parts_digest_changed_at: new Date(NOW).toISOString() }); updates.push(patch) }
        return { data: hit.map(r => ({ id: r.id })), error: null }
      }
      return q
    },
  }
}

describe('unsubscribe tokens', () => {
  it('round-trips, with no rider id in clear', () => {
    const t = makeUnsubToken(RIDER, NOW, ENV)
    expect(t).not.toContain(RIDER)
    expect(Buffer.from(t.split('.')[2], 'base64url').toString('latin1')).not.toContain(RIDER)
    expect(readUnsubToken(t, NOW + 1000, ENV)).toEqual({ userId: RIDER, issuedAt: NOW })
  })

  it('refuses a token from another key, a changed one, an expired one and junk', () => {
    const t = makeUnsubToken(RIDER, NOW, ENV)
    expect(readUnsubToken(t, NOW, OTHER)).toBeNull()
    const [iv, tag, data] = t.split('.')
    // Change a byte, not the last character: its low bits can be padding, which decodes the same.
    const bytes = Buffer.from(data, 'base64url')
    bytes[bytes.length - 1] ^= 1
    const flipped = bytes.toString('base64url')
    expect(readUnsubToken([iv, tag, flipped].join('.'), NOW, ENV)).toBeNull()
    expect(readUnsubToken(t, NOW + TTL_MS + 1, ENV)).toBeNull()
    expect(readUnsubToken(t, NOW - 10 * 60000, ENV)).toBeNull() // made in the future
    for (const junk of [null, '', 'a.b', 'a.b.c', 'x'.repeat(400), `${t}.x`]) expect(readUnsubToken(junk, NOW, ENV)).toBeNull()
  })

  it('makes no token when hosted without the key', () => {
    expect(makeUnsubToken(RIDER, NOW, { VERCEL: '1' })).toBeNull()
  })
})

describe('unsubscribe()', () => {
  const on = (extra = {}) => [{ id: RIDER, parts_digest: true, parts_digest_changed_at: '2026-12-01T00:00:00Z', ...extra }]

  it('turns the email off once; the same link again answers like an unknown one', async () => {
    const rows = on()
    const db = fakeDb(rows)
    const t = makeUnsubToken(RIDER, NOW, ENV)
    expect(await unsubscribe({ db, token: t, now: NOW + 1000, env: ENV })).toBe('off')
    expect(rows[0].parts_digest).toBe(false)
    expect(db.updates).toEqual([{ parts_digest: false }])
    expect(await unsubscribe({ db, token: t, now: NOW + 2000, env: ENV })).toBe('invalid')
    expect(await unsubscribe({ db, token: 'nope', now: NOW, env: ENV })).toBe('invalid')
  })

  it('an old link does nothing after the rider turned the email back on', async () => {
    const t = makeUnsubToken(RIDER, NOW, ENV)
    const db = fakeDb(on({ parts_digest_changed_at: new Date(NOW + 60000).toISOString() }))
    expect(await unsubscribe({ db, token: t, now: NOW + 120000, env: ENV })).toBe('invalid')
    expect(db.updates).toEqual([])
  })

  it('throws when the setting can not be read', async () => {
    await expect(unsubscribe({ db: fakeDb(on(), { fail: true }), token: makeUnsubToken(RIDER, NOW, ENV), now: NOW, env: ENV }))
      .rejects.toThrow('Could not read the setting')
  })
})

describe('the route', () => {
  const handler = (router, method) => router.stack.find(l => l.route?.methods[method]).route.stack
  const res = () => {
    const r = { headers: {}, set: (k, v) => { r.headers[k] = v; return r }, status: c => { r.code = c; return r },
      json: b => { r.body = b; return r }, redirect: (c, url) => { r.code = c; r.url = url; return r } }
    return r
  }

  it('a GET only opens the page, with the token after # so it never reaches a server log', () => {
    const r = res()
    handler(unsubscribeRouter({ getDb: () => null }), 'get').at(-1).handle({ query: { t: 'a.b.c' } }, r)
    expect(r).toMatchObject({ code: 303, url: '/unsubscribe#a.b.c' })
  })

  it('a POST answers the same for a bad link and 503 without the database', async () => {
    const post = router => handler(router, 'post').at(-1).handle
    const r = res()
    await post(unsubscribeRouter({ getDb: () => fakeDb([]), env: ENV }))({ query: {}, body: { t: 'bad' } }, r)
    expect(r.body).toEqual({ off: false })
    const r2 = res()
    await post(unsubscribeRouter({ getDb: () => null, env: ENV }))({ query: {}, body: {} }, r2)
    expect(r2.code).toBe(503)
  })

  it('mail apps post List-Unsubscribe=One-Click with the token in the address', async () => {
    const rows = [{ id: RIDER, parts_digest: true, parts_digest_changed_at: null }]
    const r = res()
    const t = makeUnsubToken(RIDER, Date.now(), ENV)
    await handler(unsubscribeRouter({ getDb: () => fakeDb(rows), env: ENV }), 'post').at(-1)
      .handle({ query: { t }, body: { 'List-Unsubscribe': 'One-Click' } }, r)
    expect(r.body).toEqual({ off: true })
    expect(rows[0].parts_digest).toBe(false)
  })
})
