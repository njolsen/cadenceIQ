'use strict'

// Wahoo (CIQ-149): Wahoo's Cloud API (https://cloud-api.wahooligan.com), OAuth 2.0. Rides
// recorded on a Wahoo ELEMNT or in Wahoo's apps reach us two ways: Wahoo's webhook as each
// workout is uploaded (wahooWebhook.cjs), and a sync of the workouts list (on connect, Sync now
// and the nightly job). Each becomes an `activities` row with source 'wahoo'; the summary gives
// the numbers, the workout's .fit file (when there is one) its best efforts and charts. No route or
// GPS positions are kept: Wahoo's API Agreement bars storing location information from its API.
//
// Needs WAHOO_CLIENT_ID / WAHOO_CLIENT_SECRET (server only) and WAHOO_REDIRECT_URI; until then
// the row says "Not set up on this server yet". A Sandbox app has small rate limits (25 calls
// in 5 minutes, 250 a day) until Wahoo approves it for Production.
//
// Tokens: integration_tokens, provider 'wahoo', account_id = Wahoo's user id (the webhook names
// the rider by it; one rider per Wahoo account). Access tokens last 2 hours, and each refresh
// returns a new refresh token (rotation), so refreshes go through freshAccessToken(), and only
// right before a call (Wahoo caps a rider at 10 unrevoked tokens).
//
// Until the owner has read Wahoo's API agreement, Wahoo rides never go to the AI coach
// (coachData.cjs), like Strava's and Garmin's. Never log tokens, codes, ids or Wahoo's bodies.

const path = require('path')
const express = require('express')
const { fmtTime, metersToMiles, metersToFeet, loadTss, debugLog, upstreamError } = require('./utils.cjs')
const { freshAccessToken } = require('./tokenStore.cjs')
const { riderStates } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { rideFromFit } = require('./fit.cjs')

const PROVIDER  = 'wahoo'
const API_BASE  = 'https://api.wahooligan.com'
const AUTH_URL  = `${API_BASE}/oauth/authorize`
const TOKEN_URL = `${API_BASE}/oauth/token`
// user_read is required (Wahoo answers 403 without it); offline_data brings the webhook.
const SCOPES = ['user_read', 'workouts_read', 'offline_data']

const WAHOO = {
  EXPIRY_MARGIN_S: 120,       // refresh a little before the 2 hours are up
  PER_PAGE:        50,        // workouts per list page
  MAX_PAGES:       10,        // a sync reads at most this many pages (rate limits)
  BACKFILL_DAYS:   90,        // the first sync
  OVERLAP_DAYS:    3,         // later syncs re-read a few days
  FIT_MAX_BYTES:   8 * 1024 * 1024,
  FIT_TIMEOUT_MS:  15000,
}
const DAY_MS = 86400000
const isoDay = ms => new Date(ms).toISOString().slice(0, 10)

// Wahoo's workout types (workout_type_id) that are rides, from its Data Types table: the
// BIKING family, without BIKING_MOTOCYCLING (17). Indoor = location INDOOR.
const RIDE_TYPES   = new Set([0, 11, 12, 13, 14, 15, 16, 49, 61, 64, 68, 70])
const INDOOR_TYPES = new Set([12, 49, 61, 68])
const VIRTUAL_TYPES = new Set([68])

const SESSION_FILE = path.join(__dirname, '..', '.wahoo-session.json')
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

const getClientId     = () => process.env.WAHOO_CLIENT_ID
const getClientSecret = () => process.env.WAHOO_CLIENT_SECRET
const getRedirectUri  = () => process.env.WAHOO_REDIRECT_URI || 'http://localhost:3001/auth/wahoo/callback'
const configured      = () => Boolean(getClientId() && getClientSecret())

function getAuthUrl(state) {
  if (!configured()) throw new Error('WAHOO_CLIENT_ID / WAHOO_CLIENT_SECRET not set')
  const params = new URLSearchParams({
    client_id:     getClientId(),
    redirect_uri:  getRedirectUri(),
    scope:         SCOPES.join(' '),
    response_type: 'code',
    state,
  })
  return `${AUTH_URL}?${params}`
}

// The credentials go in the form body, never the address (addresses end up in logs).
async function tokenRequest(body, fetchImpl = fetch) {
  const res = await fetchImpl(TOKEN_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    new URLSearchParams({ client_id: getClientId(), client_secret: getClientSecret(), ...body }).toString(),
  })
  if (!res.ok) {
    const err = upstreamError('Wahoo token error', res.status, await res.text())
    if (body.grant_type === 'refresh_token' && (res.status === 400 || res.status === 401)) err.revoked = true
    throw err
  }
  return res.json()
}

const tokensFrom = (data, previousRefresh = null, now = Date.now()) => ({
  accessToken:  data.access_token,
  refreshToken: data.refresh_token || previousRefresh,
  expiresAt:    now + Math.max(0, (Number(data.expires_in) || 7200) - WAHOO.EXPIRY_MARGIN_S) * 1000,
})

async function wahooFetch(pathname, { token, method = 'GET', fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${API_BASE}${pathname}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
  if (!res.ok) {
    const err = upstreamError('Wahoo API', res.status, await res.text())
    err.status = res.status // only a refused refresh token counts as revoked (tokenRequest)
    throw err
  }
  return res.status === 204 ? null : res.json().catch(() => null)
}

// The callback: code → tokens → Wahoo's user id. Run as the rider (asRider).
async function connectWahoo(code, { db = getAdmin() } = {}) {
  const st = riders.current()
  if (st.store.kind === 'db' && !st.store.userId) throw new Error('Sign in to CadenceIQ before connecting Wahoo')
  const tokens = tokensFrom(await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: getRedirectUri() }))
  const me = await wahooFetch('/v1/user', { token: tokens.accessToken })
  const accountId = me?.id != null ? String(me.id) : null
  if (!accountId) throw new Error('Wahoo didn’t say which account this is. Try again')
  if (db && st.store.kind === 'db') {
    const { data: others, error } = await db.from('integration_tokens').select('user_id')
      .eq('provider', PROVIDER).eq('account_id', accountId).neq('user_id', st.store.userId)
    if (error) throw new Error('Could not check the Wahoo account')
    if (others.length) throw new Error('This Wahoo account is already connected to another CadenceIQ rider')
  }
  // Nothing personal from /v1/user is kept: only its id, to match the webhook.
  st.session = { ...tokens, profile: null, connectedAt: new Date().toISOString(), accountId }
  st.readAt = Date.now()
  await st.store.save(st.session)
}

// Parallel requests share one refresh per rider (the refresh token rotates).
async function getAccessToken() {
  const current = await getSession()
  if (!current) throw new Error('Not connected to Wahoo')
  if (Date.now() < current.expiresAt) return current.accessToken
  const st = riders.current()
  st.refreshing ??= freshAccessToken(st.store, current, async refreshToken =>
    tokensFrom(await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }), refreshToken))
    .finally(() => { st.refreshing = null })
  st.session = await st.refreshing
  return st.session.accessToken
}

async function getWahooStatus() {
  const s = await getSession()
  if (!s) return { connected: false, configured: configured() }
  return { connected: true, configured: configured(), name: null, connectedAt: s.connectedAt ?? null } // no profile kept, so no name
}

// Everything we got from Wahoo goes: its rides, then the tokens. Throws, so the tokens stay for
// a retry when the rides couldn't be deleted.
async function forgetWahooRider(db, userId) {
  const rides = await db.from('activities').delete().eq('user_id', userId).eq('source', PROVIDER)
  if (rides.error) throw new Error('Could not delete the rides saved from Wahoo. Try again')
  const tokens = await db.from('integration_tokens').delete().eq('user_id', userId).eq('provider', PROVIDER)
  if (tokens.error) throw new Error('Could not remove wahoo tokens')
}

// Disconnect (and Delete my account): access is revoked at Wahoo (DELETE /v1/permissions), then
// our copy goes.
async function disconnectWahoo() {
  const st = riders.current()
  if (await getSession()) {
    try {
      await wahooFetch('/v1/permissions', { token: await getAccessToken(), method: 'DELETE' })
    } catch (e) {
      debugLog('[Wahoo] revoke failed:', e.message) // our side still goes
    }
  }
  if (st.store.kind === 'db' && st.store.userId) await forgetWahooRider(getAdmin(), st.store.userId)
  else await st.store.clear()
  st.session = null
}

// ─── Workouts → rides ──────────────────────────────────────────────────────────

const num = v => {
  const n = typeof v === 'string' ? Number(v) : v
  return Number.isFinite(n) ? n : null
}
const within = (v, lo, hi) => (v != null && v >= lo && v <= hi ? v : null)

// A chart series without its lat / lon columns (see mapWorkout).
function withoutPositions(series) {
  if (!series || typeof series !== 'object') return null
  const { lat: _lat, lon: _lon, ...rest } = series
  return rest
}

// The rider's local date of an instant, in Wahoo's time_zone for the workout (else UTC).
function localDate(instant, timeZone) {
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
    } catch { /* not a time zone: UTC */ }
  }
  return instant.toISOString().slice(0, 10)
}

// A Wahoo workout (with its workout_summary) → the API's activity shape (activityRows.js makes the
// row), scored at the rider's FTP. null when it isn't a finished ride. Field names are Wahoo's
// documented ones; decimals come as strings. fromFit: what the .fit file added (rideFromFit), or null.
function mapWorkout(workout, { scoring, rideLoad, fromFit = null }) {
  const w = workout ?? {}
  const s = w.workout_summary
  const type = num(w.workout_type_id)
  if (!s || s.id == null || !RIDE_TYPES.has(type)) return null
  const start = new Date(w.starts)
  if (!Number.isFinite(start.getTime())) return null
  const moving  = Math.round(num(s.duration_active_accum) ?? 0)
  const elapsed = Math.round(num(s.duration_total_accum) ?? moving)
  if (moving <= 0) return null
  const distanceM  = within(num(s.distance_accum), 0, 2e6) ?? 0
  const elevationM = within(num(s.ascent_accum), 0, 20000) ?? 0
  const avgPower = Math.round(within(num(s.power_avg), 0, 2500) ?? 0)
  const np       = Math.round(within(num(s.power_bike_np_last), 0, 2500) ?? 0) || fromFit?.normalized_power || 0
  const avgHr    = Math.round(within(num(s.heart_rate_avg), 0, 250) ?? 0)
  const load = rideLoad({ seconds: moving, normalizedPower: np || null, avgPower: avgPower || null, ftp: scoring?.ftp ?? null, avgHr: avgHr || null, thresholdHr: scoring?.thresholdHr ?? null })
  const indoor = INDOOR_TYPES.has(type)
  return {
    id:               `wahoo_${s.id}`,
    external_id:      String(s.id),
    source:           PROVIDER,
    name:             String(s.name || w.name || (indoor ? 'Indoor ride' : 'Ride')).slice(0, 200),
    sport:            'cycling',
    sport_type:       VIRTUAL_TYPES.has(type) ? 'virtual_ride' : indoor ? 'indoor_ride' : 'ride',
    date:             localDate(start, s.time_zone),
    start_time:       start.toISOString(),
    moving_time_s:    moving,
    elapsed_time_s:   elapsed,
    duration:         fmtTime(moving),
    distance_m:       distanceM,
    distance_mi:      distanceM ? +metersToMiles(distanceM) : 0,
    elevation_m:      elevationM,
    elevation_ft:     elevationM ? Math.round(metersToFeet(elevationM)) : 0,
    calories:         Math.round(within(num(s.calories_accum), 0, 20000) ?? 0),
    cadence:          Math.round(within(num(s.cadence_avg), 0, 250) ?? 0),
    heart_rate:       avgHr,
    max_hr:           fromFit?.max_hr || 0,
    avg_power:        avgPower,
    normalized_power: np,
    est_tss:          load.tss,
    tss_estimated:    load.tssEstimated,
    tss_method:       load.tssMethod,
    intensity_factor: load.intensityFactor,
    trainer:          indoor,
    device:           fromFit?.device || 'Wahoo',
    // From the .fit file (CIQ-146, CIQ-248). No route and no positions: Wahoo's API Agreement bars
    // storing location information from its API, so only the charts' other columns are kept.
    best_efforts:     fromFit?.best_efforts ?? null,
    route:            null,
    series:           withoutPositions(fromFit?.series),
  }
}

// The workout's .fit file, read for what the summary lacks. Only an https address that came from
// Wahoo's own API answer is fetched; too big, too slow or unreadable → null (the summary is enough).
async function readFit(url, scoring, fetchImpl = fetch) {
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) return null
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(WAHOO.FIT_TIMEOUT_MS) })
    if (!res.ok) return null
    const size = Number(res.headers?.get?.('content-length'))
    if (size > WAHOO.FIT_MAX_BYTES) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > WAHOO.FIT_MAX_BYTES) return null
    const { rideLoad } = await loadTss()
    return await rideFromFit(buf, { ftp: scoring?.ftp ?? null, rideLoad })
  } catch (e) {
    debugLog('[Wahoo] .fit not read:', e.name)
    return null
  }
}

async function rideFrom(workout, scoring, { fetchImpl = fetch, withFit = true } = {}) {
  const { rideLoad } = await loadTss()
  if (!mapWorkout(workout, { scoring, rideLoad })) return null
  const fromFit = withFit ? await readFit(workout.workout_summary?.file?.url, scoring, fetchImpl) : null
  return mapWorkout(workout, { scoring, rideLoad, fromFit })
}

// Rides from the workouts list since a date (newest first, so it stops at the first older one).
// Run as the rider.
async function getWahooRides(since, scoring, { fetchImpl = fetch } = {}) {
  const token = await getAccessToken()
  const sinceMs = new Date(`${since}T00:00:00Z`).getTime() - DAY_MS // a day's slack for time zones
  const rides = []
  for (let page = 1; page <= WAHOO.MAX_PAGES; page++) {
    const body = await wahooFetch(`/v1/workouts?page=${page}&per_page=${WAHOO.PER_PAGE}`, { token, fetchImpl })
    const list = Array.isArray(body?.workouts) ? body.workouts : []
    let older = false
    for (const w of list) {
      if (new Date(w?.starts).getTime() < sinceMs) { older = true; break }
      const ride = await rideFrom(w, scoring, { fetchImpl })
      if (ride) rides.push(ride)
    }
    if (older || list.length < WAHOO.PER_PAGE) break
  }
  return rides
}

// One workout by id (the webhook names it; we read it from Wahoo as the rider, so only Wahoo's
// own answer, and its file address, are used). → ride or null.
async function getWahooRide(workoutId, scoring, { fetchImpl = fetch } = {}) {
  if (!/^\d{1,20}$/.test(String(workoutId))) return null
  const token = await getAccessToken()
  try {
    const workout = await wahooFetch(`/v1/workouts/${workoutId}`, { token, fetchImpl })
    // The summary can come on its own (a workout just uploaded): read it from its endpoint.
    if (workout && !workout.workout_summary && RIDE_TYPES.has(num(workout.workout_type_id))) {
      workout.workout_summary = await wahooFetch(`/v1/workouts/${workoutId}/workout_summary`, { token, fetchImpl }).catch(() => null)
    }
    return await rideFrom(workout, scoring, { fetchImpl })
  } catch (e) {
    if (e.status === 404) return null
    throw e
  }
}

async function scoringFor(db, userId) {
  const { data } = await db.from('profiles').select('ftp, threshold_hr').eq('id', userId).maybeSingle()
  return { ftp: data?.ftp ?? null, thresholdHr: data?.threshold_hr ?? null }
}

async function saveRides(db, userId, rides) {
  if (!rides.length) return 0
  const { activityRow, upsertBatches } = await import('../src/lib/activityRows.js')
  const rows = rides.map(r => activityRow(userId, r))
  for (const batch of upsertBatches(rows)) {
    const { error } = await db.from('activities').upsert(batch, { onConflict: 'user_id,source,external_id' })
    if (error) throw new Error('Could not save the Wahoo rides')
  }
  return rows.length
}

// Where to start: a few days before the newest saved Wahoo ride, else the backfill window.
async function wahooSince(db, userId, now = Date.now()) {
  const { data, error } = await db.from('activities').select('date')
    .eq('user_id', userId).eq('source', PROVIDER).order('date', { ascending: false }).limit(1)
  if (error) throw new Error('Could not read saved Wahoo rides')
  return data[0]
    ? isoDay(new Date(`${data[0].date}T12:00:00Z`).getTime() - WAHOO.OVERLAP_DAYS * DAY_MS)
    : isoDay(now - WAHOO.BACKFILL_DAYS * DAY_MS)
}

// Fetch and save one rider's rides since a date (Sync now, and the nightly job). Run as the rider.
async function saveWahooRides(db, userId, since) {
  return saveRides(db, userId, await getWahooRides(since, await scoringFor(db, userId)))
}

// /api/wahoo/status | sync | disconnect, behind the sign-in check (requests run as the rider).
function wahooRouter() {
  const router = express.Router()
  router.get('/status', async (_req, res) => {
    try { res.json(await getWahooStatus()) } catch (err) { res.status(500).json({ error: err.message }) }
  })
  router.post('/sync', async (req, res) => {
    const db = getAdmin()
    if (!db || !req.userId) return res.status(503).json({ error: 'Wahoo rides are saved to the database: sign in on a server that has it' })
    try {
      if (!(await getSession())) return res.json({ connected: false, saved: 0 })
      const since = await wahooSince(db, req.userId)
      res.json({ connected: true, saved: await saveWahooRides(db, req.userId, since), since })
    } catch (err) {
      console.error('/api/wahoo/sync error:', err.message)
      res.status(err.status === 429 ? 429 : 502).json({ error: err.status === 429 ? 'Wahoo is busy: try again in a few minutes' : err.message })
    }
  })
  router.post('/disconnect', async (_req, res) => {
    try { await disconnectWahoo(); res.json({ success: true }) } catch (err) { res.status(500).json({ error: err.message }) }
  })
  return router
}

module.exports = {
  WAHOO, SCOPES, RIDE_TYPES, INDOOR_TYPES,
  getAuthUrl, connectWahoo, getWahooStatus, disconnectWahoo, forgetWahooRider,
  mapWorkout, readFit, getWahooRides, getWahooRide, saveRides, scoringFor, wahooSince, saveWahooRides,
  wahooRouter, tokensFrom, tokenRequest, configured,
}
