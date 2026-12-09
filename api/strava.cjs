'use strict'

// Strava: OAuth 2.0 connect + ride history. Garmin and Zwift both upload to Strava, so
// this is the POC bridge to every ride without the unofficial Garmin login (CIQ-12).
// Needs a free Strava API app (strava.com/settings/api): STRAVA_CLIENT_ID / _SECRET in .env.

const crypto = require('crypto')
const fetch  = require('node-fetch')
const fs     = require('fs')
const path   = require('path')
const { fmtTime, metersToMiles, metersToFeet, loadTss, debugLog, upstreamError } = require('./utils.cjs')

const API_BASE  = 'https://www.strava.com/api/v3'
const AUTH_URL  = 'https://www.strava.com/oauth/authorize'
const TOKEN_URL = 'https://www.strava.com/oauth/token'
const DEAUTH_URL = 'https://www.strava.com/oauth/deauthorize'
const SCOPE     = 'read,activity:read_all'   // read_all includes rides marked private
const PER_PAGE  = 200                         // Strava's maximum
const MAX_PAGES = 30                          // 6,000 activities: a safety stop, not a real limit

// Tokens survive server restarts; gitignored like the Whoop and Garmin sessions.
const SESSION_FILE = path.join(__dirname, '..', '.strava-session.json')

let session = null // { accessToken, refreshToken, expiresAt (ms), athlete: { firstname, lastname } }

try {
  if (fs.existsSync(SESSION_FILE)) {
    session = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'))
    console.log('[Strava] Session restored')
  }
} catch (e) {
  console.warn('[Strava] Could not restore session:', e.message)
}

function persistSession() {
  try { fs.writeFileSync(SESSION_FILE, JSON.stringify(session), { mode: 0o600 }) }
  catch (e) { console.warn('[Strava] Could not persist session:', e.message) }
}

function clearPersistedSession() {
  try { if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE) }
  catch { /* nothing to remove */ }
}

// ─── OAuth ─────────────────────────────────────────────────────────────────────

function getClientId()     { return process.env.STRAVA_CLIENT_ID }
function getClientSecret() { return process.env.STRAVA_CLIENT_SECRET }
function getRedirectUri()  { return process.env.STRAVA_REDIRECT_URI || 'http://localhost:3001/auth/strava/callback' }

// One-time states for the login round trip, so a callback we didn't start is refused.
const pendingStates = new Map() // state → expires at (ms)

function getAuthUrl() {
  if (!getClientId() || !getClientSecret()) throw new Error('STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET not set')
  const state = crypto.randomBytes(16).toString('hex')
  const now = Date.now()
  for (const [s, exp] of pendingStates) if (exp < now) pendingStates.delete(s)
  pendingStates.set(state, now + 10 * 60 * 1000)
  const params = new URLSearchParams({
    client_id:       getClientId(),
    redirect_uri:    getRedirectUri(),
    response_type:   'code',
    approval_prompt: 'auto',
    scope:           SCOPE,
    state,
  })
  return `${AUTH_URL}?${params}`
}

async function tokenRequest(body) {
  const res = await fetch(TOKEN_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    new URLSearchParams({ client_id: getClientId(), client_secret: getClientSecret(), ...body }).toString(),
  })
  if (!res.ok) throw upstreamError('Strava token error', res.status, await res.text())
  return res.json()
}

function storeTokens(data) {
  session = {
    ...session,
    accessToken:  data.access_token,
    refreshToken: data.refresh_token || session?.refreshToken,
    expiresAt:    data.expires_at * 1000 - 60 * 1000,
  }
}

// state and scope come from the callback's query. Strava lets the athlete untick
// "View data about your activities", so check it was granted.
async function connectStrava(code, state, scope) {
  const exp = pendingStates.get(state)
  pendingStates.delete(state)
  if (!exp || exp < Date.now()) throw new Error('Strava login expired or was not started here. Try again')
  if (!String(scope || '').split(',').some(s => s.startsWith('activity:read'))) {
    throw new Error('Strava activity access was not granted. Connect again and leave "View data about your activities" ticked')
  }
  const data = await tokenRequest({ grant_type: 'authorization_code', code })
  session = null
  storeTokens(data)
  session.athlete = data.athlete ? { firstname: data.athlete.firstname, lastname: data.athlete.lastname } : null
  session.connectedAt = new Date().toISOString()
  persistSession()
}

async function getAccessToken() {
  if (!session) throw new Error('Not connected to Strava')
  if (Date.now() >= session.expiresAt) {
    storeTokens(await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken }))
    persistSession()
  }
  return session.accessToken
}

function getStravaStatus() {
  if (!session) return { connected: false, configured: Boolean(getClientId() && getClientSecret()) }
  const a = session.athlete
  return {
    connected:   true,
    name:        a ? [a.firstname, a.lastname].filter(Boolean).join(' ') : 'Strava athlete',
    connectedAt: session.connectedAt ?? null,
  }
}

// Revokes the app's access at Strava too, so disconnecting really disconnects.
async function disconnectStrava() {
  const token = session?.accessToken
  session = null
  clearPersistedSession()
  activityCache.clear()
  if (!token) return
  try {
    await fetch(DEAUTH_URL, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
  } catch (e) {
    debugLog('[Strava] deauthorize failed:', e.message)
  }
}

// ─── Activities ────────────────────────────────────────────────────────────────

async function stravaFetch(pathname, params = {}) {
  const token = await getAccessToken()
  const url = new URL(`${API_BASE}${pathname}`)
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v))
  debugLog('[Strava fetch]', pathname)
  const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 429) throw new Error('Strava rate limit reached (100 requests per 15 min). Try again later')
  if (!res.ok) throw upstreamError('Strava API', res.status, await res.text())
  return res.json()
}

// Every activity that started between two epoch seconds (end optional), oldest first.
async function fetchActivities(after, before) {
  const all = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await stravaFetch('/athlete/activities', { after, before, page, per_page: PER_PAGE })
    all.push(...batch)
    if (batch.length < PER_PAGE) break
  }
  return all.sort((a, b) => a.start_date.localeCompare(b.start_date))
}

const CYCLING_TYPES = new Set(['Ride', 'VirtualRide', 'MountainBikeRide', 'GravelRide', 'EBikeRide', 'EMountainBikeRide', 'Velomobile', 'Handcycle'])

// A Strava summary activity → the API's activity shape, plus what the database keeps
// (external_id, elapsed_time_s, gear_id). Strava's own power estimate (device_watts
// false) is not a measurement, so those rides get a duration estimate like any ride
// without a power meter.
function mapActivity(a, ftp, rideLoad) {
  const type     = a.sport_type || a.type || 'Workout'
  const cycling  = CYCLING_TYPES.has(type)
  const measured = Boolean(a.device_watts)
  const avgPower = measured ? Math.round(a.average_watts || 0) : 0
  const np       = measured ? Math.round(a.weighted_average_watts || 0) : 0
  const load     = rideLoad({ seconds: a.moving_time || 0, normalizedPower: np || null, avgPower: avgPower || null, ftp })
  return {
    id:               `strava_${a.id}`,
    external_id:      String(a.id),
    source:           'strava',
    name:             a.name || type,
    sport:            cycling ? 'cycling' : type === 'Run' || type === 'TrailRun' || type === 'VirtualRun' ? 'running' : 'other',
    sport_type:       type === 'VirtualRide' ? 'virtual_ride' : type.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase(),
    // start_date_local is the athlete's wall-clock time written with a Z, so its date is the local date.
    date:             (a.start_date_local || a.start_date).substring(0, 10),
    start_time:       new Date(a.start_date),
    moving_time_s:    a.moving_time || 0,
    elapsed_time_s:   a.elapsed_time || 0,
    duration:         fmtTime(a.moving_time || 0),
    distance_m:       a.distance || 0,
    distance_mi:      a.distance ? +metersToMiles(a.distance) : 0,
    elevation_m:      a.total_elevation_gain || 0,
    elevation_ft:     a.total_elevation_gain ? Math.round(metersToFeet(a.total_elevation_gain)) : 0,
    // For rides, kJ of work ≈ kcal burned (body efficiency ~24%); Strava only reports kJ in summaries.
    calories:         measured && a.kilojoules ? Math.round(a.kilojoules) : 0,
    cadence:          a.average_cadence ? Math.round(a.average_cadence) : 0,
    heart_rate:       a.average_heartrate ? Math.round(a.average_heartrate) : 0,
    max_hr:           a.max_heartrate ? Math.round(a.max_heartrate) : 0,
    avg_power:        avgPower,
    normalized_power: np,
    est_tss:          load.tss,
    tss_estimated:    load.tssEstimated,
    intensity_factor: load.intensityFactor,
    gear_id:          a.gear_id || null,
    trainer:          Boolean(a.trainer),
  }
}

function epochOf(dateStr) {
  return Math.floor(new Date(`${dateStr}T00:00:00Z`).getTime() / 1000)
}

// For /api/activities. A day of margin each side because the range is in local dates
// and Strava filters by UTC; the calendar keys by each ride's own local date anyway.
const activityCache = new Map() // `${start}|${end}|${ftp}` → { ts, activities }
const CACHE_TTL = 15 * 60 * 1000

async function getStravaActivities(start, end, ftp) {
  if (!session) return { activities: [], connected: false }
  const key = `${start}|${end}|${ftp}`
  const hit = activityCache.get(key)
  if (hit && Date.now() - hit.ts < CACHE_TTL) return { activities: hit.activities, connected: true }
  const { rideLoad } = await loadTss()
  const after  = start ? epochOf(start) - 86400 : undefined
  const before = end ? epochOf(end) + 2 * 86400 : undefined
  const activities = (await fetchActivities(after, before))
    .map(a => mapActivity(a, ftp, rideLoad))
    .filter(a => (!start || a.date >= start) && (!end || a.date <= end))
  activityCache.clear()
  activityCache.set(key, { ts: Date.now(), activities })
  return { activities, connected: true }
}

// For the history import: everything since a local date, mapped and scored.
async function getStravaHistory(since, ftp) {
  if (!session) throw new Error('Not connected to Strava')
  const { rideLoad } = await loadTss()
  return (await fetchActivities(epochOf(since) - 86400)).map(a => mapActivity(a, ftp, rideLoad))
}

module.exports = {
  getAuthUrl,
  connectStrava,
  getStravaStatus,
  disconnectStrava,
  getStravaActivities,
  getStravaHistory,
  mapActivity,
}
