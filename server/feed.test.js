import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import express from 'express'
import { createRequire } from 'node:module'
import { decodeRoute, encodeRoute } from '../src/lib/route'
import { seriesFrom } from '../src/lib/rideSeries'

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
// The saved copy of the ride: one point every 10 m north from the start, with power and heart rate.
const series = seriesFrom(Array.from({ length: 300 }, (_, i) => ({ t: 1000 + i, dist: i * 11, lat: 40 + i * 0.0001, lon: -105, alt: 1600, power: 210, hr: 150 })))
let copies = [{ id: RIDE, source: 'upload', series, normalized_power: 221, best_efforts: { 60: 300 } }]
const table = name => {
  const q = { filters: [], then: resolve => resolve({ data: name === 'activities' ? copies.map(c => ({ user_id: 'owner', start_time: row.at, ...c })) : [], error: null }) }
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

  it('opens a ride with only what its owner shares', async () => {
    const { status, json } = await call(`/${RIDE}`)
    expect(status).toBe(200)
    expect(json).toMatchObject({ np: null, efforts: null, shared: null })
    expect(Object.keys(json.series).sort()).toEqual(['alt', 'dist', 'lat', 'lon', 'speed', 't', 'v'])
    // Nothing within 500 m of the start, and time and distance count from the first point left.
    expect(Math.min(...json.series.lat)).toBeGreaterThan(40.0044)
    expect([json.series.t[0], json.series.dist[0]]).toEqual([0, 0])
    expect((await call(`/${OTHER}`)).status).toBe(404)
  })

  it('sends power and heart rate when shared, and no positions without the map', async () => {
    visible = [{ ...row, show_power: true, show_hr: true, show_route: false }]
    const { json } = await call(`/${RIDE}`)
    expect(json).toMatchObject({ np: 221, efforts: { 60: 300 } })
    expect(json.series.power).toHaveLength(300)
    expect(json.series.hr).toHaveLength(300)
    expect(json.series.lat).toBeUndefined()
    visible = [row]
  })

  it('gives the owner their whole ride and says what others see', async () => {
    const { json } = await call(`/${RIDE}`, { rider: 'owner' })
    expect(json.shared).toEqual({ route: true, power: false, hr: false })
    expect(json.series.power).toHaveLength(300)
    expect(json.series.lat[0]).toBe(40)
    expect(decodeRoute(json.ride.route[0])).toHaveLength(3)
    expect(json.np).toBe(221)
  })
})
