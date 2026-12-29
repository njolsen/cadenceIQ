import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { Buffer } from 'node:buffer'
import { gzipSync } from 'node:zlib'
import { encodeRoute } from '../src/lib/route'

const require = createRequire(import.meta.url)
const { addTimes } = require('./groupRides.cjs')

const EVENT = '11111111-1111-4111-8111-111111111111'
const START = '2026-12-19T15:00:00Z'
const NOW = Date.parse('2026-12-19T20:00:00Z')
const line = encodeRoute(Array.from({ length: 101 }, (_, i) => [40 + (100 + i) * 0.0001, -105]))
const event = {
  id: EVENT, group_id: 'g', kind: 'ride', starts_at: START,
  group_event_segments: [{ segment_id: 's1', group_segments: { line } }],
}

// A .gpx riding north at one point a second, from the ride's start.
const gpx = (type = 'cycling') => `<?xml version="1.0"?><gpx><trk><type>${type}</type><trkseg>${Array.from({ length: 300 }, (_, i) =>
  `<trkpt lat="${(40 + i * 0.0001).toFixed(6)}" lon="-105"><time>${new Date(Date.parse(START) + i * 1000).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`
const file = text => gzipSync(Buffer.from(text))

// A stand-in for the service-key client.
function fakeDb({ member = true, others = [], ev = event, route = null, block = false } = {}) {
  const writes = []
  const from = name => {
    let action = 'select', row
    const q = {
      maybeSingle: async () => ({
        data: name === 'group_events' ? ev : name === 'group_routes' ? route && { line: route }
          : name === 'rider_blocks' ? (block ? { user_id: 'x' } : null) : member ? { user_id: 'me' } : null,
        error: null,
      }),
      then: resolve => {
        if (action !== 'select') writes.push({ name, action, row })
        resolve({ data: action === 'select' ? others : null, error: null })
      },
    }
    for (const m of ['select', 'eq', 'neq']) q[m] = () => q
    q.insert = rows => { action = 'insert'; row = rows; return q }
    q.upsert = rows => { action = 'upsert'; row = rows; return q }
    q.delete = () => { action = 'delete'; return q }
    return q
  }
  return { from, writes }
}

describe('addTimes', () => {
  it('times the rider and replaces what they had', async () => {
    const db = fakeDb()
    expect(await addTimes(db, 'me', EVENT, file(gpx()), NOW)).toEqual({ timed: 1, of: 1 })
    expect(db.writes.map(w => w.action)).toEqual(['delete', 'insert', 'upsert'])
    expect(db.writes[1].row[0]).toMatchObject({ event_id: EVENT, segment_id: 's1', group_id: 'g', user_id: 'me' })
    expect(db.writes[1].row[0].elapsed_s).toBeCloseTo(100, 0)
  })
  it('takes an event outside a group from its poster and their followers only', async () => {
    const ev = { ...event, group_id: null, user_id: 'poster' }
    expect(await addTimes(fakeDb({ ev }), 'me', EVENT, file(gpx()), NOW)).toEqual({ timed: 1, of: 1 })
    expect(await addTimes(fakeDb({ ev, member: false }), 'poster', EVENT, file(gpx()), NOW)).toEqual({ timed: 1, of: 1 })
    await expect(addTimes(fakeDb({ ev, member: false }), 'me', EVENT, file(gpx()), NOW)).rejects.toMatchObject({ status: 404 })
  })
  it('takes any rider on an event with a start point, unless one blocked the other', async () => {
    const ev = { ...event, group_id: null, user_id: 'poster', start_lat: 40 }
    const db = fakeDb({ ev, member: false })
    expect(await addTimes(db, 'me', EVENT, file(gpx()), NOW)).toEqual({ timed: 1, of: 1 })
    expect(db.writes.at(-1)).toMatchObject({ name: 'group_event_rsvps', row: { user_id: 'me', status: 'going' } })
    await expect(addTimes(fakeDb({ ev, block: true }), 'me', EVENT, file(gpx()), NOW)).rejects.toMatchObject({ status: 404 })
  })
  it('wants the file to follow the event’s route', async () => {
    const ev = { ...event, route_id: 'r' }
    const on = encodeRoute(Array.from({ length: 101 }, (_, i) => [40 + i * 0.00029, -105]))
    const off = encodeRoute(Array.from({ length: 101 }, (_, i) => [40, -105 + i * 0.00029]))
    expect(await addTimes(fakeDb({ ev, route: on }), 'me', EVENT, file(gpx()), NOW)).toEqual({ timed: 1, of: 1 })
    await expect(addTimes(fakeDb({ ev, route: off }), 'me', EVENT, file(gpx()), NOW)).rejects.toMatchObject({ status: 422 })
  })
  it('refuses a stranger, a late file, a virtual ride and someone else’s file', async () => {
    await expect(addTimes(fakeDb({ member: false }), 'me', EVENT, file(gpx()), NOW)).rejects.toMatchObject({ status: 404 })
    await expect(addTimes(fakeDb(), 'me', EVENT, file(gpx()), NOW + 4 * 86400000)).rejects.toMatchObject({ status: 409 })
    await expect(addTimes(fakeDb(), 'me', EVENT, file(gpx()), Date.parse(START) - 3600000)).rejects.toMatchObject({ status: 400 })
    await expect(addTimes(fakeDb(), 'me', EVENT, file(gpx('VirtualRide')), NOW)).rejects.toMatchObject({ status: 400 })
    const db = fakeDb()
    await addTimes(db, 'me', EVENT, file(gpx()), NOW)
    const { elapsed_s, started_at } = db.writes[1].row[0]
    const taken = fakeDb({ others: [{ segment_id: 's1', user_id: 'them', elapsed_s: String(elapsed_s), started_at }] })
    await expect(addTimes(taken, 'me', EVENT, file(gpx()), NOW)).rejects.toMatchObject({ status: 409 })
    expect(taken.writes).toEqual([])
  })
})
