import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const express = require('express')
const { appleHealthRouter, appleRouter, appleDayRow, hashKey, KEY_PREFIX } = require('./appleHealth.cjs')

const NOW = new Date('2026-12-16T13:00:00Z')

// In-memory integration_tokens and recovery_days behind the bits of supabase-js the routers use.
function fakeDb(tables) {
  const from = name => {
    const rows = tables[name]
    const filters = []
    let op = 'select', payload = null, conflict = null, desc = false, max = null
    const match = r => filters.every(([k, v]) => r[k] === v)
    const run = () => {
      if (op === 'upsert') {
        const keys = conflict.split(',')
        const i = rows.findIndex(r => keys.every(k => r[k] === payload[k]))
        if (i >= 0) rows[i] = { ...rows[i], ...payload }; else rows.push({ ...payload })
        return { error: null }
      }
      if (op === 'delete') {
        for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i])) rows.splice(i, 1)
        return { error: null }
      }
      let found = rows.filter(match)
      if (desc) found = [...found].sort((a, b) => b.date.localeCompare(a.date))
      if (max) found = found.slice(0, max)
      return { data: found, error: null }
    }
    const b = {
      select: () => b,
      upsert: (row, o) => { op = 'upsert'; payload = row; conflict = o.onConflict; return b },
      delete: () => { op = 'delete'; return b },
      eq: (k, v) => { filters.push([k, v]); return b },
      order: (_k, o) => { desc = o?.ascending === false; return b },
      limit: n => { max = n; return b },
      maybeSingle: () => Promise.resolve({ data: run().data[0] ?? null, error: null }),
      then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
    }
    return b
  }
  return { from }
}

describe('appleDayRow', () => {
  it('reads a Shortcut\'s values: numbers, strings with units, lists', () => {
    const { row } = appleDayRow({ date: '2026-12-16', hrv: ['48', 52], restingHr: '51 bpm', sleepMinutes: [210, 200.4], activeCalories: 612.6, restingCalories: '1720' }, NOW)
    expect(row).toEqual({ date: '2026-12-16', source: 'apple', hrv_ms: 50, resting_hr: 51, sleep_hours: 6.84, calories: 2333 })
  })
  it('drops values outside what a body can do, keeps the rest', () => {
    const { row } = appleDayRow({ date: '2026-12-15', hrv: 900, restingHr: 'n/a', sleepHours: 7.5, calories: 99999 }, NOW)
    expect(row).toMatchObject({ hrv_ms: null, resting_hr: null, sleep_hours: 7.5, calories: null })
  })
  it('needs a recent date and something to save', () => {
    expect(appleDayRow({ hrv: 50 }, NOW).error).toMatch(/date/)
    expect(appleDayRow({ date: '2026-11-01', hrv: 50 }, NOW).error).toMatch(/last 7 days/)
    expect(appleDayRow({ date: '2026-12-18', hrv: 50 }, NOW).error).toMatch(/last 7 days/)
    expect(appleDayRow({ date: '2026-12-16' }, NOW).error).toMatch(/Nothing to save/)
  })
})

let server, base, tables, rider
async function start() {
  const db = fakeDb(tables)
  const app = express()
  app.use(express.json())
  app.use('/api/apple/health', appleHealthRouter({ db, now: () => NOW }))
  app.use((req, _res, next) => { req.userId = rider; next() })
  app.use('/api/apple', appleRouter({ db, now: () => NOW }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/apple`
}
const send = (key, body) => fetch(`${base}/health`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body),
})

beforeEach(async () => { tables = { integration_tokens: [], recovery_days: [] }; rider = 'rider-1'; await start() })
afterEach(() => new Promise(r => server.close(r)))

describe('the Apple Health routes', () => {
  it('a key is shown once and only its hash is kept; the Shortcut saves a day with it', async () => {
    expect(await (await fetch(`${base}/status`)).json()).toEqual({ connected: false, configured: true })
    const { key } = await (await fetch(`${base}/key`, { method: 'POST' })).json()
    expect(key.startsWith(KEY_PREFIX)).toBe(true)
    expect(JSON.stringify(tables.integration_tokens)).not.toContain(key)
    expect(tables.integration_tokens[0]).toMatchObject({ user_id: 'rider-1', provider: 'apple', account_id: hashKey(key) })

    const r = await send(key, { date: '2026-12-16', hrv: 55, sleepHours: 7.2 })
    expect(r.status).toBe(200)
    expect(tables.recovery_days).toEqual([expect.objectContaining({ user_id: 'rider-1', date: '2026-12-16', source: 'apple', hrv_ms: 55, sleep_hours: 7.2 })])
    expect(await (await fetch(`${base}/status`)).json()).toMatchObject({ connected: true, lastDay: '2026-12-16' })
  })

  it('refuses a missing or unknown key, and an old key after a new one or Disconnect', async () => {
    expect((await send(null, { date: '2026-12-16', hrv: 55 })).status).toBe(401)
    expect((await send(`${KEY_PREFIX}nope`, { date: '2026-12-16', hrv: 55 })).status).toBe(401)
    const first = (await (await fetch(`${base}/key`, { method: 'POST' })).json()).key
    const second = (await (await fetch(`${base}/key`, { method: 'POST' })).json()).key
    expect((await send(first, { date: '2026-12-16', hrv: 55 })).status).toBe(401)
    expect((await send(second, { date: '2026-12-16', hrv: 55 })).status).toBe(200)
    await fetch(`${base}/disconnect`, { method: 'POST' })
    expect((await send(second, { date: '2026-12-16', hrv: 55 })).status).toBe(401)
    expect(tables.recovery_days).toHaveLength(1) // saved days stay
  })

  it('a key only ever writes its own rider\'s days', async () => {
    const a = (await (await fetch(`${base}/key`, { method: 'POST' })).json()).key
    rider = 'rider-2'
    await (await fetch(`${base}/key`, { method: 'POST' })).json()
    await send(a, { date: '2026-12-16', restingHr: 50 })
    expect(tables.recovery_days.map(r => r.user_id)).toEqual(['rider-1'])
  })

  it('says what was wrong with a bad body', async () => {
    const key = (await (await fetch(`${base}/key`, { method: 'POST' })).json()).key
    const r = await send(key, { hrv: 55 })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toMatch(/date/)
  })
})
