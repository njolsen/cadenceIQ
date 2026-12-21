'use strict'

// Oura Ring (CIQ-170): the Oura API v2, OAuth 2.0 with the `daily` scope only (readiness,
// sleep and activity summaries; read only). Each morning's readiness, the night's sleep (HRV,
// lowest heart rate, sleep time) and the day's calories become a recovery_days row with
// source 'oura', written by the server with the service key: when the app loads
// (POST /api/oura/sync) and by the nightly job (jobs/sync.cjs).
//
// Needs OURA_CLIENT_ID / OURA_CLIENT_SECRET (server only) and OURA_REDIRECT_URI; until then the
// row says "Not set up on this server yet". An Oura app takes 10 riders before Oura approves it.
//
// Oura's API agreement bars using its data for AI: nothing from source 'oura' goes to Claude
// (coachData.cjs drops it, like Strava and Garmin rides).
//
// Tokens: integration_tokens, provider 'oura', encrypted like the others; refreshes go through
// freshAccessToken() (one at a time per rider, in case Oura rotates the refresh token).
// Never log tokens, codes, the rider's id or Oura's bodies.

const path = require('path')
const express = require('express')
const { debugLog, upstreamError } = require('./utils.cjs')
const { freshAccessToken } = require('./tokenStore.cjs')
const { riderStates } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')

const AUTH_URL   = 'https://cloud.ouraring.com/oauth/authorize'
const TOKEN_URL  = 'https://api.ouraring.com/oauth/token'
const REVOKE_URL = 'https://api.ouraring.com/oauth/revoke'
const API_BASE   = 'https://api.ouraring.com/v2/usercollection'
const SCOPE      = 'daily'
const PROVIDER   = 'oura'

const BACKFILL_DAYS = 180 // the first sync, like Whoop
const OVERLAP_DAYS  = 3   // re-read a few days: late syncs from the ring, today's calories
const DAY_MS = 86400000
const isoDay = ms => new Date(ms).toISOString().slice(0, 10)

const SESSION_FILE = path.join(__dirname, '..', '.oura-session.json')
const DB_CACHE_MS  = 60 * 1000

const riders = riderStates(PROVIDER, SESSION_FILE)

async function getSession() {
  const st = riders.current()
  if (st.session === undefined || (st.store.kind === 'db' && Date.now() - st.readAt > DB_CACHE_MS)) {
    st.session = await st.store.load()
    st.readAt = Date.now()
  }
  return st.session
}

// ─── OAuth ─────────────────────────────────────────────────────────────────────

const getClientId     = () => process.env.OURA_CLIENT_ID
const getClientSecret = () => process.env.OURA_CLIENT_SECRET
const getRedirectUri  = () => process.env.OURA_REDIRECT_URI || 'http://localhost:3001/auth/oura/callback'
const configured      = () => Boolean(getClientId() && getClientSecret())

function getAuthUrl(state) {
  if (!configured()) throw new Error('OURA_CLIENT_ID / OURA_CLIENT_SECRET not set')
  const params = new URLSearchParams({
    response_type: 'code',
    client_id:     getClientId(),
    redirect_uri:  getRedirectUri(),
    scope:         SCOPE,
    state,
  })
  return `${AUTH_URL}?${params.toString()}`
}

async function tokenRequest(body) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getClientId(), client_secret: getClientSecret(), ...body }).toString(),
  })
  if (!res.ok) throw upstreamError('Oura token error', res.status, await res.text())
  return res.json()
}

const tokensFrom = (data, previousRefresh = null) => ({
  accessToken:  data.access_token,
  refreshToken: data.refresh_token || previousRefresh,
  expiresAt:    Date.now() + ((data.expires_in ?? 86400) - 60) * 1000,
})

// The callback: code → tokens, saved for the rider the login was started by (asRider).
async function connectOura(code) {
  const st = riders.current()
  if (st.store.kind === 'db' && !st.store.userId) throw new Error('Sign in to CadenceIQ before connecting Oura')
  const tokens = tokensFrom(await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: getRedirectUri() }))
  st.session = { ...tokens, profile: null, connectedAt: new Date().toISOString() }
  st.readAt = Date.now()
  await st.store.save(st.session)
}

async function getAccessToken() {
  const current = await getSession()
  if (!current) throw new Error('Not connected to Oura')
  if (Date.now() < current.expiresAt) return current.accessToken
  const st = riders.current()
  st.refreshing ??= freshAccessToken(st.store, current, async refreshToken =>
    tokensFrom(await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }), refreshToken))
    .finally(() => { st.refreshing = null })
  st.session = await st.refreshing
  return st.session.accessToken
}

async function getOuraStatus() {
  const s = await getSession()
  if (!s) return { connected: false, configured: configured() }
  return { connected: true, configured: configured(), connectedAt: s.connectedAt ?? null }
}

// Disconnect: Oura's access is revoked (best effort), then the tokens go. Saved days stay.
async function disconnectOura() {
  const st = riders.current()
  const session = await getSession()
  if (session) {
    try {
      const token = await getAccessToken()
      await fetch(`${REVOKE_URL}?${new URLSearchParams({ access_token: token })}`, { method: 'GET' })
    } catch (e) {
      debugLog('[Oura] revoke failed:', e.message) // our side still goes
    }
  }
  await st.store.clear()
  st.session = null
}

// ─── Days ──────────────────────────────────────────────────────────────────────

async function ouraFetchAll(collection, params) {
  const token = await getAccessToken()
  const out = []
  let next = null
  do {
    const url = new URL(`${API_BASE}/${collection}`)
    Object.entries({ ...params, ...(next ? { next_token: next } : {}) }).forEach(([k, v]) => url.searchParams.set(k, v))
    debugLog('[Oura fetch]', collection)
    const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) throw upstreamError('Oura API', res.status, await res.text())
    const page = await res.json()
    out.push(...(page.data ?? []))
    next = page.next_token ?? null
  } while (next)
  return out
}

const within = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null)

// The night a day's numbers come from: Oura's main sleep (long_sleep) for that day, else the
// longest sleep that isn't a rest period.
function mainSleep(sleeps) {
  const real = sleeps.filter(s => s.type !== 'rest' && s.type !== 'deleted')
  return real.find(s => s.type === 'long_sleep')
    ?? [...real].sort((a, b) => (b.total_sleep_duration ?? 0) - (a.total_sleep_duration ?? 0))[0]
    ?? null
}

// Oura's readiness, sleeps and daily activity → recovery_days rows (without user_id) from
// `since` on. Oura dates each by its `day` (the morning the sleep ends). Pure.
function ouraDayRows(readiness, sleeps, activity, since) {
  const days = new Map()
  const day = d => (days.get(d) ?? days.set(d, { readiness: null, sleeps: [], activity: null }).get(d))
  for (const r of readiness) if (r.day) day(r.day).readiness = r
  for (const s of sleeps) if (s.day) day(s.day).sleeps.push(s)
  for (const a of activity) if (a.day) day(a.day).activity = a

  const rows = []
  for (const [date, d] of days) {
    if (date < since) continue
    const sleep = mainSleep(d.sleeps)
    const row = {
      date,
      source:           PROVIDER,
      recovery_score:   within(d.readiness?.score, 0, 100),
      hrv_ms:           within(Math.round(sleep?.average_hrv), 1, 300),        // RMSSD, like Whoop
      resting_hr:       within(Math.round(sleep?.lowest_heart_rate), 20, 150),
      sleep_hours:      within(sleep?.total_sleep_duration != null ? Math.round(sleep.total_sleep_duration / 36) / 100 : NaN, 0, 16),
      sleep_efficiency: within(sleep?.efficiency, 0, 100),
      calories:         within(Math.round(d.activity?.total_calories), 0, 20000),
      wake_time:        sleep?.bedtime_end ?? null,
    }
    if ([row.recovery_score, row.hrv_ms, row.resting_hr, row.sleep_hours, row.calories].every(v => v == null)) continue
    rows.push(row)
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}

// Every day since a date, as rows. Run as the rider.
async function getOuraDays(since, now = Date.now()) {
  if (!(await getSession())) throw new Error('Not connected to Oura')
  const params = { start_date: isoDay(new Date(`${since}T00:00:00Z`).getTime() - DAY_MS), end_date: isoDay(now + DAY_MS) }
  const [readiness, sleeps, activity] = await Promise.all([
    ouraFetchAll('daily_readiness', params),
    ouraFetchAll('sleep', params),
    ouraFetchAll('daily_activity', params),
  ])
  return ouraDayRows(readiness, sleeps, activity, since)
}

// Where to start: a few days before the newest saved Oura day, else the backfill window.
async function ouraSince(db, userId, now = Date.now()) {
  const { data, error } = await db.from('recovery_days').select('date')
    .eq('user_id', userId).eq('source', PROVIDER).order('date', { ascending: false }).limit(1)
  if (error) throw new Error('Could not read saved Oura days')
  return data[0]
    ? isoDay(new Date(`${data[0].date}T12:00:00Z`).getTime() - OVERLAP_DAYS * DAY_MS)
    : isoDay(now - BACKFILL_DAYS * DAY_MS)
}

// Fetch and save one rider's days (the app on load, and the nightly job). → number saved.
async function saveOuraDays(db, userId, since) {
  const rows = (await getOuraDays(since)).map(r => ({ ...r, user_id: userId }))
  if (!rows.length) return 0
  const { error } = await db.from('recovery_days').upsert(rows, { onConflict: 'user_id,date,source' })
  if (error) throw new Error('Could not save the Oura days')
  return rows.length
}

// /api/oura/status | sync | disconnect, behind the sign-in check (requests run as the rider).
function ouraRouter() {
  const router = express.Router()
  router.get('/status', async (_req, res) => {
    try { res.json(await getOuraStatus()) } catch (err) { res.status(500).json({ error: err.message }) }
  })
  router.post('/sync', async (req, res) => {
    const db = getAdmin()
    if (!db || !req.userId) return res.status(503).json({ error: 'Oura days are saved to the database: sign in on a server that has it' })
    try {
      if (!(await getSession())) return res.json({ connected: false, saved: 0 })
      const since = await ouraSince(db, req.userId)
      res.json({ connected: true, saved: await saveOuraDays(db, req.userId, since), since })
    } catch (err) {
      console.error('/api/oura/sync error:', err.message)
      res.status(502).json({ error: err.message })
    }
  })
  router.post('/disconnect', async (_req, res) => {
    try { await disconnectOura(); res.json({ success: true }) } catch (err) { res.status(500).json({ error: err.message }) }
  })
  return router
}

module.exports = { getAuthUrl, connectOura, getOuraStatus, disconnectOura, getOuraDays, ouraDayRows, ouraSince, saveOuraDays, ouraRouter, SCOPE }
