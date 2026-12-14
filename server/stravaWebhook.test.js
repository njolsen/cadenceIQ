import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRequire } from 'module'
import process from 'process'

const require = createRequire(import.meta.url)
const express = require('express')
const { webhookRouter, handleEvent, verifyToken, subscribe, subscriptionStatus } = require('./stravaWebhook.cjs')

// Fake deps: athlete 42 is riders u1 and u2; Strava answers `answers[path]` (default 200).
function fakeDeps(answers = {}) {
  const log = []
  return {
    log,
    ridersFor: async athleteId => (athleteId === '42' ? ['u1', 'u2'] : []),
    status: async (userId, path) => { log.push(`ask ${userId} ${path}`); return answers[`${userId} ${path}`] ?? answers[path] ?? 200 },
    deleteRide: async (userId, id) => { log.push(`delete ${userId} ${id}`) },
    forget: async userId => { log.push(`forget ${userId}`) },
  }
}

const deleteEvent = { object_type: 'activity', aspect_type: 'delete', object_id: 999, owner_id: 42 }
const deauthEvent = { object_type: 'athlete', aspect_type: 'update', object_id: 42, owner_id: 42, updates: { authorized: 'false' } }

describe('Strava webhook events (CIQ-97)', () => {
  it('deletes a ride Strava confirms is gone, for every rider connected as that athlete', async () => {
    const deps = fakeDeps({ '/activities/999': 404 })
    expect(await handleEvent(deleteEvent, deps)).toEqual({ done: ['ride deleted', 'ride deleted'] })
    expect(deps.log).toEqual(['ask u1 /activities/999', 'delete u1 999', 'ask u2 /activities/999', 'delete u2 999'])
  })

  it('keeps the ride when Strava still has it (a forged or stale event)', async () => {
    const deps = fakeDeps({ '/activities/999': 200 })
    expect(await handleEvent(deleteEvent, deps)).toEqual({ done: ['kept', 'kept'] })
    expect(deps.log.some(l => l.startsWith('delete'))).toBe(false)
  })

  it('keeps the ride when our access is gone (the deauthorization event handles that)', async () => {
    const deps = fakeDeps({ '/activities/999': 401 })
    await handleEvent(deleteEvent, deps)
    expect(deps.log.some(l => l.startsWith('delete'))).toBe(false)
  })

  it('forgets a rider only when Strava really refuses our access', async () => {
    const deps = fakeDeps({ 'u1 /athlete': 401, 'u2 /athlete': 200 })
    expect(await handleEvent(deauthEvent, deps)).toEqual({ done: ['forgotten', 'still connected'] })
    expect(deps.log).toContain('forget u1')
    expect(deps.log).not.toContain('forget u2')
  })

  it('ignores creates, updates, other athletes and malformed events', async () => {
    const deps = fakeDeps({ '/activities/999': 404, '/athlete': 401 })
    for (const e of [
      { ...deleteEvent, aspect_type: 'create' },
      { ...deleteEvent, aspect_type: 'update', updates: { title: 'x' } },
      { ...deauthEvent, updates: { authorized: 'true' } },
      { ...deleteEvent, owner_id: 7 },
      { object_type: 'activity', aspect_type: 'delete' },
      null,
    ]) expect((await handleEvent(e, deps)).done).toEqual([])
    expect(deps.log.filter(l => !l.startsWith('ask'))).toEqual([])
  })
})

describe('the webhook route', () => {
  let server, base, deps
  beforeEach(async () => {
    process.env.OAUTH_STATE_SECRET = 'test-secret'
    deps = fakeDeps({ '/activities/999': 404 })
    const app = express()
    app.use(express.json())
    app.use('/api/strava/webhook', webhookRouter({ deps }))
    await new Promise(r => { server = app.listen(0, r) })
    base = `http://127.0.0.1:${server.address().port}/api/strava/webhook`
  })
  afterEach(() => { server.close(); delete process.env.OAUTH_STATE_SECRET })

  const check = params => fetch(`${base}?${new URLSearchParams(params)}`)

  it('answers Strava’s subscription check only with our verify token', async () => {
    const ok = await check({ 'hub.mode': 'subscribe', 'hub.verify_token': verifyToken('test-secret'), 'hub.challenge': 'abc' })
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ 'hub.challenge': 'abc' })
    const wrong = await check({ 'hub.mode': 'subscribe', 'hub.verify_token': 'guess', 'hub.challenge': 'abc' })
    expect(wrong.status).toBe(403)
  })

  it('applies an event and answers 200, also when applying it fails', async () => {
    const post = body => fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    expect((await post(deleteEvent)).status).toBe(200)
    expect(deps.log).toContain('delete u1 999')
    deps.deleteRide = async () => { throw new Error('db down') }
    expect((await post(deleteEvent)).status).toBe(200)
  })
})

describe('the subscription', () => {
  it('derives a stable verify token from the state secret, never the secret itself', () => {
    expect(verifyToken('s1')).toBe(verifyToken('s1'))
    expect(verifyToken('s1')).not.toBe(verifyToken('s2'))
    expect(verifyToken('s1')).not.toContain('s1')
    expect(verifyToken('s1')).toHaveLength(32)
  })

  it('refuses to subscribe a local server Strava can’t reach', async () => {
    await expect(subscribe('http://localhost:5173')).rejects.toThrow(/hosted site/)
  })
})

// CIQ-137: the server calls Node's own fetch (node-fetch is gone), so a module's upstream call
// goes through globalThis.fetch with a real Response.
describe('built-in fetch (CIQ-137)', () => {
  const env = { ...process.env }
  afterEach(() => { vi.unstubAllGlobals(); process.env = { ...env } })

  it('asks Strava through the global fetch and reads its Response', async () => {
    process.env.STRAVA_CLIENT_ID = 'id'
    process.env.STRAVA_CLIENT_SECRET = 'secret'
    const asked = []
    vi.stubGlobal('fetch', async url => { asked.push(String(url).split('?')[0]); return Response.json([{ callback_url: 'https://example.test/api/strava/webhook' }]) })
    const status = await subscriptionStatus('https://example.test')
    expect(asked).toEqual(['https://www.strava.com/api/v3/push_subscriptions'])
    expect(status).toMatchObject({ configured: true, subscribed: true })
  })
  it('no server file loads node-fetch', async () => {
    const fs = require('fs'), path = require('path')
    const dir = path.dirname(new URL(import.meta.url).pathname)
    const files = [...fs.readdirSync(dir), ...fs.readdirSync(path.join(dir, 'jobs')).map(f => `jobs/${f}`)].filter(f => f.endsWith('.cjs'))
    for (const f of files) expect(fs.readFileSync(path.join(dir, f), 'utf8'), f).not.toMatch(/require\(['"]node-fetch['"]\)/)
  })
})
