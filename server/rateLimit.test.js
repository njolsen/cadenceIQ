import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const express = require('express')
const { rateLimit, clientIp, bucketFor, RULES } = require('./rateLimit.cjs')

// A fake service-key client counting hits per bucket, like public.rate_hit().
function fakeDb({ fail = false } = {}) {
  const hits = new Map(), calls = []
  return {
    hits, calls,
    rpc: async (name, { p_bucket, p_window_seconds }) => {
      calls.push({ name, p_bucket, p_window_seconds })
      if (fail) return { data: null, error: { message: 'down' } }
      const n = (hits.get(p_bucket) ?? 0) + 1
      hits.set(p_bucket, n)
      return { data: [{ hits: n, retry_after: 42 }], error: null }
    },
  }
}

const rules = { test: { by: 'ip', limit: 2, window: 60 }, mine: { by: 'rider', limit: 1, window: 300 } }

let server, base, db, rider
beforeAll(async () => {
  db = fakeDb()
  const app = express()
  app.use((req, _res, next) => { req.userId = rider; next() })
  app.get('/ip', rateLimit('test', { getDb: () => db, rules }), (_req, res) => res.json({ ok: true }))
  app.get('/rider', rateLimit('mine', { getDb: () => db, rules }), (_req, res) => res.json({ ok: true }))
  app.get('/down', rateLimit('test', { getDb: () => fakeDb({ fail: true }), rules }), (_req, res) => res.json({ ok: true }))
  app.get('/local', rateLimit('test', { getDb: () => null, rules }), (_req, res) => res.json({ ok: true }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}`
})
afterAll(() => server.close())

const get = (path, headers = {}) => fetch(base + path, { headers })

describe('rate limits (CIQ-135)', () => {
  it('lets requests through up to the limit, then answers 429 with when to try again', async () => {
    const ip = { 'x-real-ip': '203.0.113.7' }
    expect((await get('/ip', ip)).status).toBe(200)
    expect((await get('/ip', ip)).status).toBe(200)
    const r = await get('/ip', ip)
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBe('42')
    expect(await r.json()).toEqual({ error: 'Too many requests. Try again in 42 seconds', code: 'rate_limited', retryAfter: 42 })
    // another address has its own count
    expect((await get('/ip', { 'x-real-ip': '203.0.113.8' })).status).toBe(200)
  })

  it('counts per rider, and skips a rule by rider when nobody is signed in', async () => {
    rider = 'rider-a'
    expect((await get('/rider')).status).toBe(200)
    expect((await get('/rider')).status).toBe(429)
    rider = 'rider-b'
    expect((await get('/rider')).status).toBe(200)
    rider = undefined
    const before = db.calls.length
    expect((await get('/rider')).status).toBe(200)
    expect(db.calls.length).toBe(before)
    expect(db.calls.find(c => c.p_bucket.startsWith('mine:')).p_window_seconds).toBe(300)
  })

  it('never stores a raw address or rider id, only a keyed hash', () => {
    for (const { p_bucket } of db.calls) {
      expect(p_bucket).toMatch(/^(test|mine):[A-Za-z0-9_-]{32}$/)
      expect(p_bucket).not.toContain('203.0.113')
      expect(p_bucket).not.toContain('rider-')
    }
    const key = new Uint8Array(32).fill(1)
    expect(bucketFor('ip', '1.2.3.4', key)).toBe(bucketFor('ip', '1.2.3.4', key))
    expect(bucketFor('ip', '1.2.3.4', key)).not.toBe(bucketFor('ip', '1.2.3.5', key))
    expect(bucketFor('ip', '1.2.3.4', key)).not.toBe(bucketFor('ip', '1.2.3.4', new Uint8Array(32).fill(2)))
  })

  it('lets the request through when the count cannot be read', async () => {
    expect((await get('/down')).status).toBe(200)
    expect((await get('/local')).status).toBe(200)
  })

  it('reads the address Vercel sets, else the socket', () => {
    const req = h => ({ get: k => h[k], socket: { remoteAddress: '::1' } })
    expect(clientIp(req({ 'x-real-ip': '198.51.100.1', 'x-forwarded-for': '10.0.0.1' }))).toBe('198.51.100.1')
    expect(clientIp(req({ 'x-forwarded-for': '198.51.100.2, 10.0.0.1' }))).toBe('198.51.100.2')
    expect(clientIp(req({}))).toBe('::1')
  })

  it('has stricter rules for the costly routes than for everything', () => {
    const perMin = r => r.limit / (r.window / 60)
    expect(perMin(RULES.signup)).toBeLessThan(perMin(RULES.ip))
    expect(perMin(RULES.ai)).toBeLessThan(perMin(RULES.rider))
    expect(perMin(RULES.upload)).toBeLessThanOrEqual(perMin(RULES.rider))
    expect(() => rateLimit('nope')).toThrow()
  })
})
