'use strict'

// Apple Watch through an iPhone Shortcut (CIQ-168). Apple Health has no web API: HealthKit
// lives on the phone. So the rider makes a key in Settings → Connections and a Shortcut on
// their iPhone (run each morning by an automation) reads last night's sleep, HRV and resting
// heart rate and yesterday's calories from Apple Health and posts them here:
//
//   POST /api/apple/health   Authorization: Bearer <the rider's key>   { date, hrv, restingHr, sleepHours, ... }
//
// The key is a random secret shown once; only its SHA-256 is kept (integration_tokens row,
// provider 'apple', account_id = the hash), so a database leak can't be replayed. It goes in a
// header, not the address, so it never lands in request logs. Make a new key or Disconnect and
// the old one stops working. Days are saved as recovery_days rows with source 'apple'; Apple
// gives no recovery score (CIQ-169), and its HRV is SDNN, so it's only ever compared with the
// rider's own history.
//
// Never log the key, the hash, the body or the rider's id.

const crypto = require('crypto')
const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')

const PROVIDER = 'apple'
const KEY_PREFIX = 'ciqa_'
const NEVER = '9999-12-31T00:00:00Z' // a key doesn't expire; the row's columns need a value
const MAX_DAYS_BACK = 7

const fail = (res, status, error) => res.status(status).json({ error })
const hashKey = key => crypto.createHash('sha256').update(String(key)).digest('hex')
const newKey = () => KEY_PREFIX + crypto.randomBytes(32).toString('base64url')

// A Shortcut's value → a number: numbers, '52.4', '52 ms', or a list of them (averaged, or
// summed for totals). null when there's nothing usable.
function num(v, { sum = false } = {}) {
  if (Array.isArray(v)) {
    const xs = v.map(x => num(x)).filter(x => x != null)
    if (!xs.length) return null
    const total = xs.reduce((a, b) => a + b, 0)
    return sum ? total : total / xs.length
  }
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  return null
}
const within = (v, lo, hi) => (v != null && v >= lo && v <= hi ? v : null)
const isoDay = d => d.toISOString().slice(0, 10)

// The posted body → a recovery_days row (without user_id), or { error }. today: the server's
// date (UTC); the rider's date may be a day either side of it.
function appleDayRow(body, today = new Date()) {
  const date = typeof body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null
  if (!date) return { error: 'date (YYYY-MM-DD) is required' }
  const earliest = isoDay(new Date(today.getTime() - (MAX_DAYS_BACK + 1) * 86400000))
  const latest = isoDay(new Date(today.getTime() + 86400000))
  if (date < earliest || date > latest) return { error: `date must be within the last ${MAX_DAYS_BACK} days` }

  const sleepHours = num(body.sleepHours, { sum: true })
    ?? (num(body.sleepMinutes, { sum: true }) != null ? num(body.sleepMinutes, { sum: true }) / 60 : null)
    ?? (num(body.sleepSeconds, { sum: true }) != null ? num(body.sleepSeconds, { sum: true }) / 3600 : null)
  const active = num(body.activeCalories, { sum: true })
  const resting = num(body.restingCalories, { sum: true })
  const calories = num(body.calories, { sum: true }) ?? (active != null || resting != null ? (active ?? 0) + (resting ?? 0) : null)

  const row = {
    date,
    source: PROVIDER,
    hrv_ms: within(Math.round(num(body.hrv) ?? NaN), 1, 300),
    resting_hr: within(Math.round(num(body.restingHr) ?? NaN), 20, 150),
    sleep_hours: within(sleepHours != null ? Math.round(sleepHours * 100) / 100 : null, 0, 16),
    calories: within(calories != null ? Math.round(calories) : null, 0, 20000),
  }
  if (row.hrv_ms == null && row.resting_hr == null && row.sleep_hours == null && row.calories == null) {
    return { error: 'Nothing to save: send hrv, restingHr, sleepHours or calories' }
  }
  return { row }
}

// POST /api/apple/health: public (a Shortcut has no CadenceIQ session), the key is the proof.
function appleHealthRouter({ db: dbOverride, now = () => new Date() } = {}) {
  const router = express.Router()
  const database = () => dbOverride ?? getAdmin()

  router.post('/', express.json({ limit: '16kb' }), async (req, res) => {
    const db = database()
    if (!db) return fail(res, 503, 'Apple Health needs the database on the server')
    const m = /^Bearer (\S+)$/.exec(req.get('authorization') || '')
    if (!m || !m[1].startsWith(KEY_PREFIX)) return fail(res, 401, 'Your CadenceIQ key is missing: check the Shortcut\'s Authorization header')
    const { data: owner, error } = await db.from('integration_tokens').select('user_id')
      .eq('provider', PROVIDER).eq('account_id', hashKey(m[1])).maybeSingle()
    if (error) return fail(res, 500, "Couldn't check the key. Try again")
    if (!owner) return fail(res, 401, 'This key no longer works: make a new one in CadenceIQ → Settings → Connections')

    const { row, error: bad } = appleDayRow(req.body, now())
    if (bad) return fail(res, 400, bad)
    const { error: saveError } = await db.from('recovery_days')
      .upsert({ ...row, user_id: owner.user_id, updated_at: now().toISOString() }, { onConflict: 'user_id,date,source' })
    if (saveError) return fail(res, 500, "Couldn't save the day. Try again")
    res.json({ saved: row.date })
  })
  return router
}

// /api/apple/status | key | disconnect: the signed-in rider's own connection.
function appleRouter({ db: dbOverride, now = () => new Date() } = {}) {
  const router = express.Router()
  const database = () => dbOverride ?? getAdmin()

  router.get('/status', async (req, res) => {
    const db = database()
    if (!db || !req.userId) return res.json({ connected: false, configured: Boolean(db) })
    const { data, error } = await db.from('integration_tokens').select('connected_at')
      .eq('user_id', req.userId).eq('provider', PROVIDER).maybeSingle()
    if (error) return fail(res, 500, "Couldn't check Apple Health")
    if (!data) return res.json({ connected: false, configured: true })
    const { data: last } = await db.from('recovery_days').select('date')
      .eq('user_id', req.userId).eq('source', PROVIDER).order('date', { ascending: false }).limit(1).maybeSingle()
    res.json({ connected: true, configured: true, connectedAt: data.connected_at, lastDay: last?.date ?? null })
  })

  // A new key (the old one, if any, stops working). Shown once: only its hash is kept.
  router.post('/key', async (req, res) => {
    const db = database()
    if (!db) return fail(res, 503, 'Apple Health needs the database on the server')
    if (!req.userId) return fail(res, 401, 'Sign in to CadenceIQ first')
    const key = newKey()
    const at = now().toISOString()
    const { error } = await db.from('integration_tokens').upsert({
      user_id: req.userId, provider: PROVIDER, account_id: hashKey(key),
      access_token: 'apple-health-key', refresh_token: 'apple-health-key', expires_at: NEVER,
      connected_at: at, updated_at: at,
    }, { onConflict: 'user_id,provider' })
    if (error) return fail(res, 500, "Couldn't make a key. Try again")
    res.json({ key })
  })

  // The key stops working. Saved days stay (like Whoop's); delete the account to remove them.
  router.post('/disconnect', async (req, res) => {
    const db = database()
    if (!db) return fail(res, 503, 'Apple Health needs the database on the server')
    if (!req.userId) return fail(res, 401, 'Sign in to CadenceIQ first')
    const { error } = await db.from('integration_tokens').delete().eq('user_id', req.userId).eq('provider', PROVIDER)
    if (error) return fail(res, 500, "Couldn't disconnect. Try again")
    res.json({ connected: false })
  })
  return router
}

module.exports = { appleHealthRouter, appleRouter, appleDayRow, hashKey, KEY_PREFIX }
