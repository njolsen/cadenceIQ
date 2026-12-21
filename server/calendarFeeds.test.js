import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'
import process from 'process'

const require = createRequire(import.meta.url)
const express = require('express')
const { calendarFeedsRouter, MAX_FEEDS } = require('./calendarFeeds.cjs')

// An in-memory calendar_feeds table behind the bits of supabase-js the router uses.
function fakeDb(rows) {
  const from = () => {
    const filters = []
    let op = 'select', head = false, inserted = null, cols = null
    const match = r => filters.every(([k, v]) => r[k] === v)
    const pick = r => cols ? Object.fromEntries(cols.split(',').map(c => c.trim()).map(c => [c, r[c]])) : r
    const run = () => {
      if (op === 'insert') {
        const row = { id: `feed-${rows.length + 1}`, created_at: '2026-12-12T00:00:00Z', ...inserted }
        rows.push(row)
        return { data: pick(row), error: null }
      }
      if (op === 'delete') {
        for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i])) rows.splice(i, 1)
        return { error: null }
      }
      const found = rows.filter(match)
      return head ? { count: found.length, error: null } : { data: found.map(pick), error: null }
    }
    const b = {
      select: (c, o = {}) => { if (op === 'select') { cols = c === 'id' ? 'id' : c; head = Boolean(o.head) } else cols = c; return b },
      insert: row => { op = 'insert'; inserted = row; return b },
      delete: () => { op = 'delete'; return b },
      eq: (k, v) => { filters.push([k, v]); return b },
      order: () => b,
      single: () => Promise.resolve(run()),
      then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
    }
    return b
  }
  return { from }
}

const CAL = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:a', 'SUMMARY:Meeting',
  'DTSTART:20261214T160000Z', 'DTEND:20261214T170000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')

let server, base, rows, fetched, feeds
async function start(userId = 'rider-1') {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => { req.userId = userId; next() })
  const fetchFeed = async url => { fetched.push(url); if (!(url in feeds)) throw new Error('The calendar link no longer works'); return feeds[url] }
  app.use('/api/calendars', calendarFeedsRouter({ db: fakeDb(rows), fetchFeed }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/calendars`
}
const post = body => fetch(`${base}/feeds`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const DAY = 'timeMin=2026-12-14T07:00:00Z&timeMax=2026-12-15T07:00:00Z&timezone=America/Denver'

beforeEach(async () => {
  rows = []; fetched = []
  feeds = { 'https://cal.example.com/work.ics': CAL, 'https://cal.example.com/home.ics': CAL }
  delete process.env.TOKEN_ENCRYPTION_KEY
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe('/api/calendars/feeds', () => {
  it('reads the link once, saves it encrypted, and never returns it', async () => {
    process.env.TOKEN_ENCRYPTION_KEY = 'a'.repeat(64)
    const r = await post({ name: '  Work  ', url: 'webcal://cal.example.com/work.ics' })
    expect(r.status).toBe(201)
    const body = await r.json()
    expect(body.feed).toEqual({ id: 'feed-1', name: 'Work', host: 'cal.example.com', createdAt: '2026-12-12T00:00:00Z' })
    expect(JSON.stringify(body)).not.toContain('work.ics')
    expect(fetched).toEqual(['https://cal.example.com/work.ics'])
    expect(rows[0].url_enc).toMatch(/^enc:v1:/)
    expect(rows[0].user_id).toBe('rider-1')
    const list = await (await fetch(`${base}/feeds`)).json()
    expect(list.feeds.map(f => f.name)).toEqual(['Work'])
    expect(JSON.stringify(list)).not.toContain('work.ics')
  })
  it('refuses a bad link, a link that is not a calendar, and a missing name, saving nothing', async () => {
    feeds['https://cal.example.com/page'] = '<html>Sign in</html>'
    expect((await post({ name: 'Work', url: 'http://cal.example.com/work.ics' })).status).toBe(400)
    const notCal = await post({ name: 'Work', url: 'https://cal.example.com/page' })
    expect(notCal.status).toBe(400)
    expect((await notCal.json()).error).toMatch(/didn't return a calendar/)
    expect((await post({ name: ' ', url: 'https://cal.example.com/work.ics' })).status).toBe(400)
    expect(rows).toEqual([])
  })
  it(`stops at ${MAX_FEEDS} links`, async () => {
    for (let i = 0; i < MAX_FEEDS; i++) expect((await post({ name: `Cal ${i}`, url: 'https://cal.example.com/work.ics' })).status).toBe(201)
    const r = await post({ name: 'One more', url: 'https://cal.example.com/work.ics' })
    expect(r.status).toBe(400)
  })
  it('removes only the rider\'s own link', async () => {
    rows.push({ id: 'theirs', user_id: 'rider-2', name: 'Theirs', host: 'x', url_enc: 'https://x/a.ics', created_at: 'now' })
    await post({ name: 'Work', url: 'https://cal.example.com/work.ics' })
    await fetch(`${base}/feeds/theirs`, { method: 'DELETE' })
    await fetch(`${base}/feeds/feed-2`, { method: 'DELETE' })
    expect(rows.map(r => r.id)).toEqual(['theirs'])
  })
})

describe('/api/calendars/events', () => {
  it('merges every feed and reports the one that failed by name', async () => {
    await post({ name: 'Work', url: 'https://cal.example.com/work.ics' })
    await post({ name: 'Home', url: 'https://cal.example.com/home.ics' })
    delete feeds['https://cal.example.com/home.ics']
    const body = await (await fetch(`${base}/events?${DAY}`)).json()
    expect(body.events).toEqual([expect.objectContaining({ title: 'Meeting', start: '2026-12-14T16:00:00.000Z', feedId: 'feed-1' })])
    expect(body.failed).toEqual([{ id: 'feed-2', name: 'Home', error: 'The calendar link no longer works' }])
  })
  it('only reads the rider\'s own feeds', async () => {
    rows.push({ id: 'theirs', user_id: 'rider-2', name: 'Theirs', host: 'x', url_enc: 'https://cal.example.com/work.ics', created_at: 'now' })
    const body = await (await fetch(`${base}/events?${DAY}`)).json()
    expect(body).toEqual({ events: [], failed: [] })
    expect(fetched).toEqual([])
  })
  it('wants a range of up to nine days', async () => {
    expect((await fetch(`${base}/events?timeMin=2026-12-14T07:00:00Z&timeMax=2026-12-24T07:00:00Z`)).status).toBe(400)
    expect((await fetch(`${base}/events`)).status).toBe(400)
  })
})

it('needs a signed-in rider', async () => {
  await new Promise(r => server.close(r))
  await start(null)
  expect((await fetch(`${base}/feeds`)).status).toBe(401)
})
