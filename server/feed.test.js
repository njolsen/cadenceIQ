import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import express from 'express'
import { createRequire } from 'node:module'
import { encodeRoute } from '../src/lib/route'

const require = createRequire(import.meta.url)
const { feedRouter, seedFor } = require('./feed.cjs')

const RIDE = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const route = encodeRoute([[40, -105], [40.03, -105], [40.03, -105.03]])
const row = {
  id: RIDE, user_id: 'owner', first_name: 'Sam', mine: false, hidden: false, group_names: [], friend: true,
  at: '2026-12-20T10:00:00Z', source: 'upload', name: 'Loop', indoor: false, moving_s: 3600, route,
  has_settings: true, show_route: true, privacy_m: 500, show_power: false, show_hr: false, avg_power: 200,
}

// A stand-in for the service-key client: records what was written; `visible` = rides this rider sees.
const writes = []
let visible = [row]
const table = name => {
  const q = { filters: [], then: resolve => resolve({ data: name === 'activities' ? [{ user_id: 'owner', start_time: row.at }] : [], error: null }) }
  for (const m of ['select', 'eq', 'in', 'not', 'order', 'limit', 'gte', 'lte']) q[m] = (...args) => { q.filters.push([m, ...args]); return q }
  for (const m of ['insert', 'upsert', 'update', 'delete']) q[m] = (...args) => { writes.push({ name, m, args, filters: q.filters }); return q }
  return q
}
const db = {
  from: table,
  rpc: async (fn, args) => ({ data: fn === 'ride_feed' ? visible.filter(r => !args.only_id || r.id === args.only_id) : [], error: null }),
}

let server, base
beforeAll(async () => {
  const app = express()
  app.use(express.json())
  app.use((req, res, next) => { req.userId = req.get('x-rider') || null; next() })
  app.use('/api/feed', feedRouter({ getDb: () => db }))
  server = app.listen(0)
  await new Promise(r => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}/api/feed`
})
afterAll(() => server.close())

const call = async (path, { method = 'GET', body, rider = 'me' } = {}) => {
  const res = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(rider ? { 'x-rider': rider } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, json: await res.json() }
}

describe('/api/feed', () => {
  it('needs a signed-in rider', async () => {
    expect((await call('', { rider: null })).status).toBe(401)
  })

  it('sends a ride as its owner shares it, never the stored route or unshared numbers', async () => {
    const { status, json } = await call('')
    expect(status).toBe(200)
    expect(json.more).toBe(false)
    expect(json.rides[0]).toMatchObject({ id: RIDE, title: 'Loop', avgPower: null })
    expect(JSON.stringify(json)).not.toContain(route)
  })

  it('takes kudos and comments only on a ride the rider can see', async () => {
    writes.length = 0
    expect((await call(`/${OTHER}/kudos`, { method: 'POST' })).status).toBe(404)
    expect((await call(`/${OTHER}/comments`, { method: 'POST', body: { body: 'hi' } })).status).toBe(404)
    expect(writes).toEqual([])
    expect((await call(`/${RIDE}/kudos`, { method: 'POST' })).status).toBe(200)
    expect((await call(`/${RIDE}/comments`, { method: 'POST', body: { body: '  nice one ' } })).status).toBe(200)
    expect(writes.map(w => w.name)).toEqual(['ride_kudos', 'ride_comments'])
    expect(writes[1].args[0]).toEqual({ activity_id: RIDE, user_id: 'me', body: 'nice one' })
    expect((await call(`/${RIDE}/comments`, { method: 'POST', body: { body: 'x'.repeat(501) } })).status).toBe(400)
  })

  it('lets the writer delete their comment, and the ride’s owner any on it', async () => {
    writes.length = 0
    await call(`/${RIDE}/comments/${OTHER}`, { method: 'DELETE' })
    await call(`/${RIDE}/comments/${OTHER}`, { method: 'DELETE', rider: 'owner' })
    const own = w => w.filters.some(f => f[0] === 'eq' && f[1] === 'user_id')
    expect(writes.map(own)).toEqual([true, false])
  })

  it('places a rider’s hidden circle the same way every time', () => {
    const env = { OAUTH_STATE_SECRET: 's' }
    expect(seedFor('a', env)).toEqual(seedFor('a', env))
    expect(seedFor('a', env)).not.toEqual(seedFor('b', env))
    visible = [row]
  })
})
