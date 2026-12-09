'use strict'

const fetch = require('node-fetch')
const path  = require('path')
const { fmtTime, loadTss, debugLog, upstreamError } = require('./utils.cjs')
const { freshAccessToken } = require('./tokenStore.cjs')
const { riderStates } = require('./riderState.cjs')

const WHOOP_BASE    = 'https://api.prod.whoop.com/developer/v2'
const TOKEN_URL     = 'https://api.prod.whoop.com/oauth/oauth2/token'
const AUTH_BASE_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth'
const SCOPES        = 'read:recovery read:sleep read:workout read:profile read:cycles offline'

// Tokens live in the integration_tokens row when the server has the Supabase service key,
// else in .whoop-session.json (see tokenStore.cjs). Each rider has their own session and
// refresh (riderState.cjs): run calls with asRider(userId, fn) from there.
const SESSION_FILE = path.join(__dirname, '..', '.whoop-session.json')
const DB_CACHE_MS  = 60 * 1000 // re-read the row this often, to see refreshes and disconnects made elsewhere

const riders = riderStates('whoop', SESSION_FILE)

async function getSession() {
  const st = riders.current()
  if (st.session === undefined || (st.store.kind === 'db' && Date.now() - st.readAt > DB_CACHE_MS)) {
    st.session = await st.store.load()
    st.readAt = Date.now()
  }
  return st.session
}

// ─── OAuth helpers ─────────────────────────────────────────────────────────────

function getClientId()     { return process.env.WHOOP_CLIENT_ID }
function getClientSecret() { return process.env.WHOOP_CLIENT_SECRET }
function getRedirectUri()  { return process.env.WHOOP_REDIRECT_URI || 'http://localhost:3001/auth/whoop/callback' }

function buildAuthUrl(state) {
  const params = new URLSearchParams({
    client_id:     getClientId(),
    redirect_uri:  getRedirectUri(),
    response_type: 'code',
    scope:         SCOPES,
    state,
  })
  return `${AUTH_BASE_URL}?${params.toString()}`
}

async function tokenRequest(body) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id:     getClientId(),
      client_secret: getClientSecret(),
      ...body,
    }).toString(),
  })
  if (!res.ok) {
    throw upstreamError('Whoop token error', res.status, await res.text())
  }
  return res.json()
}

async function exchangeCode(code) {
  return tokenRequest({
    grant_type:   'authorization_code',
    code,
    redirect_uri: getRedirectUri(),
  })
}

async function refreshTokens(refreshToken) {
  const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken })
  return {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt:    Date.now() + (data.expires_in - 60) * 1000,
  }
}

// Parallel requests share one refresh per rider: Whoop rotates the refresh token, so a
// second refresh with the same token would be rejected.
async function getAccessToken() {
  const current = await getSession()
  if (!current) throw new Error('Not connected to Whoop')
  if (Date.now() < current.expiresAt) return current.accessToken
  const st = riders.current()
  st.refreshing ??= freshAccessToken(st.store, current, refreshTokens).finally(() => { st.refreshing = null })
  st.session = await st.refreshing
  return st.session.accessToken
}

// ─── API fetch helper ──────────────────────────────────────────────────────────

async function whoopFetch(path, params = {}) {
  const token = await getAccessToken()
  const url = new URL(`${WHOOP_BASE}${path}`)
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v))
  debugLog('[Whoop fetch]', path)
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    throw upstreamError('Whoop API', res.status, await res.text())
  }
  return res.json()
}

// Paginate through a collection endpoint until we have all records in range
async function fetchAll(path, params = {}) {
  const records = []
  let nextToken = null
  do {
    const p = { limit: 25, ...params }
    if (nextToken) p.nextToken = nextToken
    const page = await whoopFetch(path, p)
    records.push(...(page.records ?? []))
    nextToken = page.next_token ?? null
  } while (nextToken)
  return records
}

// ─── Data mappers ──────────────────────────────────────────────────────────────

function isoToDateStr(iso) {
  return iso ? iso.substring(0, 10) : null
}

// Local date and time of a UTC timestamp at a Whoop timezone_offset ('-05:00').
// Whoop records the offset where the athlete was, so this is right even when the
// server runs in another timezone. Without an offset, falls back to the server's own.
function localParts(iso, offset) {
  const d = new Date(iso)
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(offset || '')
  const offMin = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : -d.getTimezoneOffset()
  const local = new Date(d.getTime() + offMin * 60000).toISOString()
  return { date: local.substring(0, 10), time: local.substring(11, 16) }
}

function mapRecovery(r) {
  const score = r.score ?? {}
  return {
    cycleId:        r.cycle_id,
    date:           isoToDateStr(r.created_at),
    recoveryScore:  score.recovery_score ?? null,
    rhr:            score.resting_heart_rate ?? null,
    hrv:            score.hrv_rmssd_milli != null ? Math.round(score.hrv_rmssd_milli) : null,
    spo2:           score.spo2_percentage ?? null,
    skinTemp:       score.skin_temp_celsius != null
                      ? parseFloat((score.skin_temp_celsius * 9/5 + 32).toFixed(1))
                      : null,
    state:          r.score_state,
  }
}

function mapSleep(s) {
  const score   = s.score ?? {}
  const stages  = score.stage_summary ?? {}
  // v2 API dropped hours_of_sleep — compute from stage millis
  const sleepMs = (stages.total_light_sleep_time_milli ?? 0)
                + (stages.total_slow_wave_sleep_time_milli ?? 0)
                + (stages.total_rem_sleep_time_milli ?? 0)
  const hoursOfSleep = sleepMs > 0 ? +(sleepMs / 3600000).toFixed(2) : null

  return {
    id:              s.id,
    date:            isoToDateStr(s.start),
    wakeAt:          s.end ?? null,
    tzOffset:        s.timezone_offset ?? null,
    nap:             s.nap ?? false,
    hoursOfSleep,
    efficiency:      score.sleep_efficiency_percentage ?? null,
    performance:     score.sleep_performance_percentage ?? null,
    respiratoryRate: score.respiratory_rate ?? null,
    state:           s.score_state,
  }
}

function mapWorkout(w, rideLoad) {
  const score = w.score ?? {}
  // Whoop gives start and end, not a duration.
  const movingSecs = w.start && w.end ? Math.max(0, Math.round((new Date(w.end) - new Date(w.start)) / 1000)) : 0
  const load = rideLoad({ seconds: movingSecs }) // Whoop has no power data: duration estimate

  // v2 workouts carry sport_name ('cycling', 'mountain-biking', 'spin'); sport_id 1 is cycling.
  const rawName = w.sport_name ? String(w.sport_name) : w.sport_id === 1 ? 'cycling' : 'Whoop workout'
  const name    = rawName.charAt(0).toUpperCase() + rawName.slice(1).replace(/[-_]/g, ' ')
  const cycling = /cycl|bik|spin/i.test(rawName) || w.sport_id === 1

  return {
    id:         `whoop_${w.id}`,
    source:     'whoop',
    name,
    sport:      cycling ? 'cycling' : 'other',
    date:       w.start ? localParts(w.start, w.timezone_offset).date : null,
    start_time: w.start ? new Date(w.start) : null,
    moving_time_s: movingSecs,
    duration:   fmtTime(movingSecs),
    distance_mi: score.distance_meter ? +(score.distance_meter / 1609.344).toFixed(1) : 0,
    heart_rate: score.average_heart_rate ?? 0,
    max_hr:     score.max_heart_rate ?? 0,
    strain:     score.strain != null ? +score.strain.toFixed(1) : null,
    calories:   score.kilojoule ? Math.round(score.kilojoule * 0.239006) : 0,
    est_tss:    load.tss,
    tss_estimated: load.tssEstimated,
  }
}

// ─── Public API ────────────────────────────────────────────────────────────────

function getAuthUrl(state) {
  if (!getClientId()) throw new Error('WHOOP_CLIENT_ID not set')
  return buildAuthUrl(state)
}

// Run as the rider who started the login (riderState.cjs asRider); with tokens in the database that
// rider must be known.
async function connectWhoop(code) {
  const st = riders.current()
  if (st.store.kind === 'db' && !st.store.userId) throw new Error('Sign in to CadenceIQ before connecting Whoop')
  const data = await exchangeCode(code)
  const session = st.session = {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token,
    expiresAt:    Date.now() + (data.expires_in - 60) * 1000,
    connectedAt:  new Date().toISOString(),
    profile:      null,
  }
  st.readAt = Date.now()
  try {
    const p = await whoopFetch('/user/profile/basic')
    session.profile = { first_name: p.first_name, last_name: p.last_name } // names only, not the email
  } catch { /* the name is optional */ }
  await st.store.save(session)
}

async function getWhoopStatus() {
  const s = await getSession()
  if (!s) return { connected: false, configured: Boolean(getClientId() && getClientSecret()) }
  return {
    connected:   true,
    configured:  true,
    name:        s.profile ? [s.profile.first_name, s.profile.last_name].filter(Boolean).join(' ') : 'Whoop User',
    connectedAt: s.connectedAt ?? null,
  }
}

async function disconnectWhoop() {
  await getSession()
  const st = riders.current()
  await st.store.clear()
  st.session = null
}

async function getLatestRecovery() {
  const end   = new Date()
  const start = new Date(end - 7 * 86400000)
  const records = await fetchAll('/recovery', {
    start: start.toISOString(),
    end:   end.toISOString(),
  })
  const scored = records.map(mapRecovery).filter(r => r.state === 'SCORED' && r.recoveryScore != null)
  scored.sort((a, b) => b.date.localeCompare(a.date)) // newest first

  const today     = scored[0] ?? null
  const yesterday = scored[1] ?? null

  // null = nothing to compare against (the UI shows no arrow)
  function trend(a, b, key) {
    if (!a || !b || a[key] == null || b[key] == null) return null
    const delta = a[key] - b[key]
    if (delta > 2) return 'up'
    if (delta < -2) return 'down'
    return 'flat'
  }

  return {
    recovery:    today?.recoveryScore ?? null,
    hrv:         today?.hrv ?? null,
    rhr:         today?.rhr ?? null,
    spo2:        today?.spo2 ?? null,
    skinTemp:    today?.skinTemp ?? null,
    hrvTrend:    trend(today, yesterday, 'hrv'),
    rhrTrend:    trend(today, yesterday, 'rhr'), // raw direction; the UI decides lower = better
    recoveryDate: today?.date ?? null,
    syncedAt:    new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase(),
  }
}

// Last night's sleep: the most recent non-nap sleep that ended today (athlete's local date).
// Sleep hours need Whoop's score; the wake time is known as soon as the sleep ends.
async function getLatestSleep() {
  const end   = new Date()
  const start = new Date(end - 3 * 86400000)
  const records = await fetchAll('/activity/sleep', {
    start: start.toISOString(),
    end:   end.toISOString(),
  })
  const nights = records.map(mapSleep)
    .filter(s => !s.nap && s.wakeAt)
    .map(s => ({ ...s, wake: localParts(s.wakeAt, s.tzOffset) }))
    .sort((a, b) => b.wakeAt.localeCompare(a.wakeAt)) // newest first

  const latest = nights[0] ?? null
  const today  = latest ? localParts(end.toISOString(), latest.tzOffset).date : null
  const last   = latest && latest.wake.date === today ? latest : null
  const prev   = last ? nights.find(s => s !== last && s.wake.date < today) ?? null : null

  const hours = s => (s?.state === 'SCORED' ? s.hoursOfSleep : null)
  const lastH = hours(last), prevH = hours(prev)
  const sleepTrend = lastH == null || prevH == null ? null
    : lastH > prevH + 0.25 ? 'up'
    : lastH < prevH - 0.25 ? 'down'
    : 'flat'

  return {
    sleep:      lastH,
    sleepTrend,
    wakeTime:   last?.wake.time ?? null,
  }
}

async function getWhoopActivities(startDate, endDate) {
  if (!(await getSession())) return { activities: [], connected: false }
  const { rideLoad } = await loadTss()
  const records = await fetchAll('/activity/workout', {
    start: `${startDate}T00:00:00Z`,
    end:   `${endDate}T23:59:59Z`,
  })
  const activities = records.map(w => mapWorkout(w, rideLoad)).filter(w => w.date && w.moving_time_s > 300)
  return { activities, connected: true }
}

async function getWhoopHistory(days = 180) {
  if (!(await getSession())) return { recovery: [], sleep: [], cycles: [] }
  const end   = new Date()
  const start = new Date(end - days * 86400000)
  const [recoveryRecs, sleepRecs, cycleRecs] = await Promise.all([
    fetchAll('/recovery',        { start: start.toISOString(), end: end.toISOString() }),
    fetchAll('/activity/sleep',  { start: start.toISOString(), end: end.toISOString() }),
    fetchAll('/cycle',           { start: start.toISOString(), end: end.toISOString() }),
  ])
  const recovery = recoveryRecs
    .map(mapRecovery)
    .filter(r => r.state === 'SCORED' && r.recoveryScore != null)
    .sort((a, b) => a.date.localeCompare(b.date))
  const sleep = sleepRecs
    .map(mapSleep)
    .filter(s => !s.nap && s.state === 'SCORED' && s.hoursOfSleep != null)
    .sort((a, b) => a.date.localeCompare(b.date))
  const cycles = cycleRecs
    .filter(c => c.score_state === 'SCORED' && c.score)
    .map(c => ({
      date:     isoToDateStr(c.start),
      strain:   c.score.strain   != null ? +c.score.strain.toFixed(1)                    : null,
      calories: c.score.kilojoule != null ? Math.round(c.score.kilojoule * 0.239006)    : null,
    }))
    .filter(c => c.date)
    .sort((a, b) => a.date.localeCompare(b.date))
  return { recovery, sleep, cycles }
}

// One row per day for the recovery_days table: the morning's recovery, the sleep it was
// scored from, and the strain of the cycle (Whoop's day) that began with that sleep.
// The date is the wake date in the athlete's local time. Unscored recoveries are skipped.
async function getWhoopDays(since) {
  if (!(await getSession())) throw new Error('Not connected to Whoop')
  const start = new Date(new Date(`${since}T00:00:00Z`).getTime() - 2 * 86400000).toISOString()
  const end   = new Date().toISOString()
  const [recoveryRecs, sleepRecs, cycleRecs] = await Promise.all([
    fetchAll('/recovery',       { start, end }),
    fetchAll('/activity/sleep', { start, end }),
    fetchAll('/cycle',          { start, end }),
  ])
  const sleeps = new Map(sleepRecs.map(s => [s.id, s]))
  const cycles = new Map(cycleRecs.map(c => [c.id, c]))

  const byDate = new Map()
  for (const r of recoveryRecs) {
    if (r.score_state !== 'SCORED' || r.score?.recovery_score == null) continue
    const sleepRec = sleeps.get(r.sleep_id) ?? null
    const cycle    = cycles.get(r.cycle_id) ?? null
    const sleep    = sleepRec ? mapSleep(sleepRec) : null
    const offset   = sleepRec?.timezone_offset ?? cycle?.timezone_offset
    const date     = localParts(sleepRec?.end ?? r.created_at, offset).date
    if (date < since) continue
    // Two cycles can end on one date (a long evening sleep starts a new one); the day keeps
    // its morning recovery, the one the athlete woke up to.
    const prev = byDate.get(date)
    if (prev && prev.createdAt < r.created_at) continue
    byDate.set(date, {
      createdAt:         r.created_at,
      date,
      recovery_score:    r.score.recovery_score,
      hrv_ms:            r.score.hrv_rmssd_milli != null ? Math.round(r.score.hrv_rmssd_milli) : null,
      resting_hr:        r.score.resting_heart_rate != null ? Math.round(r.score.resting_heart_rate) : null,
      sleep_hours:       sleep?.state === 'SCORED' ? sleep.hoursOfSleep : null,
      sleep_efficiency:  sleep?.state === 'SCORED' && sleep.efficiency != null ? Math.round(sleep.efficiency) : null,
      sleep_performance: sleep?.state === 'SCORED' && sleep.performance != null ? Math.round(sleep.performance) : null,
      strain:            cycle?.score?.strain != null ? +cycle.score.strain.toFixed(1) : null,
      wake_time:         sleepRec?.end ?? null,
    })
  }
  return [...byDate.values()]
    .map(({ createdAt: _createdAt, ...day }) => day)
    .sort((a, b) => a.date.localeCompare(b.date))
}

module.exports = {
  getAuthUrl,
  connectWhoop,
  getWhoopStatus,
  disconnectWhoop,
  getLatestRecovery,
  getLatestSleep,
  getWhoopActivities,
  getWhoopHistory,
  getWhoopDays,
}
