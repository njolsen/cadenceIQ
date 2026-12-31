'use strict'

// Strava: OAuth 2.0 connect + ride history. Garmin and Zwift both upload to Strava, so
// this is the POC bridge to every ride without the unofficial Garmin login (CIQ-12).
// Needs a free Strava API app (strava.com/settings/api): STRAVA_CLIENT_ID / _SECRET in .env.

const path   = require('path')
const { fmtTime, metersToMiles, metersToFeet, loadTss, loadPlatforms, loadRoutes, debugLog, upstreamError } = require('./utils.cjs')
const { freshAccessToken } = require('./tokenStore.cjs')
const { riderStates } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { stravaCapacity, athleteLimit } = require('./stravaCapacity.cjs')

const API_BASE  = 'https://www.strava.com/api/v3'
const AUTH_URL  = 'https://www.strava.com/oauth/authorize'
const TOKEN_URL = 'https://www.strava.com/oauth/token'
const DEAUTH_URL = 'https://www.strava.com/oauth/deauthorize'
// read_all includes rides marked private; write lets rides done in CadenceIQ go to Strava (CIQ-208)
const SCOPE     = 'read,activity:read_all,activity:write'
const PER_PAGE  = 200                         // Strava's maximum
const MAX_PAGES = 30                          // 6,000 activities: a safety stop, not a real limit

// Tokens live in the integration_tokens row when the server has the Supabase service key,
// else in .strava-session.json (see tokenStore.cjs). Each rider has their own session,
// refresh and activity cache (riderState.cjs): run calls with asRider(userId, fn) from there.
const SESSION_FILE = path.join(__dirname, '..', '.strava-session.json')
const DB_CACHE_MS  = 60 * 1000

const riders = riderStates('strava', SESSION_FILE, () => ({ activityCache: new Map() }))

async function getSession() {
  const st = riders.current()
  if (st.session === undefined || (st.store.kind === 'db' && Date.now() - st.readAt > DB_CACHE_MS)) {
    st.session = await st.store.load()
    st.readAt = Date.now()
  }
  return st.session
}

// ─── OAuth ─────────────────────────────────────────────────────────────────────

function getClientId()     { return process.env.STRAVA_CLIENT_ID }
function getClientSecret() { return process.env.STRAVA_CLIENT_SECRET }
function getRedirectUri()  { return process.env.STRAVA_REDIRECT_URI || 'http://localhost:3001/auth/strava/callback' }

// state comes from oauthState.cjs; the server checks it on the way back.
function getAuthUrl(state) {
  if (!getClientId() || !getClientSecret()) throw new Error('STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET not set')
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
  if (!res.ok) {
    const text = await res.text()
    const err = upstreamError('Strava token error', res.status, text)
    if (body.grant_type === 'refresh_token' && refreshTokenRejected(text)) err.revoked = true
    throw err
  }
  return res.json()
}

// Strava answers a refresh token the athlete revoked (strava.com → Settings → My Apps) with
// errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }]. A wrong
// client secret names the Application instead, so it never reads as a revoked rider.
function refreshTokenRejected(text) {
  try {
    return (JSON.parse(text).errors ?? []).some(e => e.resource === 'RefreshToken' && e.code === 'invalid')
  } catch {
    return false
  }
}

const tokensFrom = (data, previousRefresh) => ({
  accessToken:  data.access_token,
  refreshToken: data.refresh_token || previousRefresh,
  expiresAt:    data.expires_at * 1000 - 60 * 1000,
})

// scope comes from the callback's query. Strava lets the athlete untick "View data about
// your activities", so check it was granted. Run as the rider who started it (asRider).
async function connectStrava(code, scope) {
  if (!String(scope || '').split(',').some(s => s.startsWith('activity:read'))) {
    throw new Error('Strava activity access was not granted. Connect again and leave "View data about your activities" ticked')
  }
  const st = riders.current()
  if (st.store.kind === 'db' && !st.store.userId) throw new Error('Sign in to CadenceIQ before connecting Strava')
  const data = await tokenRequest({ grant_type: 'authorization_code', code })
  st.session = {
    ...tokensFrom(data),
    // The granted scope rides along in the profile: Strava lets the athlete untick write (CIQ-208).
    profile:     { ...(data.athlete ? { first_name: data.athlete.firstname, last_name: data.athlete.lastname } : {}), scope: String(scope) },
    connectedAt: new Date().toISOString(),
    accountId:   data.athlete?.id != null ? String(data.athlete.id) : null, // maps webhook events (CIQ-97)
  }
  st.readAt = Date.now()
  st.activityCache.clear()
  await st.store.save(st.session)
}

// Parallel requests share one refresh per rider.
async function getAccessToken() {
  const current = await getSession()
  if (!current) throw new Error('Not connected to Strava')
  if (Date.now() < current.expiresAt) return current.accessToken
  const st = riders.current()
  st.refreshing ??= freshAccessToken(st.store, current, async refreshToken =>
    tokensFrom(await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }), refreshToken))
    .finally(() => { st.refreshing = null })
  st.session = await st.refreshing
  return st.session.accessToken
}

async function getStravaStatus() {
  const s = await getSession()
  if (!s) {
    // Is there room for one more rider at Strava (CIQ-140)? A failed count never blocks Connect.
    const { limit, full } = await stravaCapacity(getAdmin()).catch(() => ({ limit: athleteLimit(), full: false }))
    return { connected: false, configured: Boolean(getClientId() && getClientSecret()), limit, full }
  }
  // Sessions saved before CIQ-14 kept the name as athlete.{firstname,lastname}.
  const p = s.profile ?? (s.athlete && { first_name: s.athlete.firstname, last_name: s.athlete.lastname })
  return {
    connected:   true,
    name:        p?.first_name || p?.last_name ? [p.first_name, p.last_name].filter(Boolean).join(' ') : 'Strava athlete',
    connectedAt: s.connectedAt ?? null,
    canUpload:   String(s.profile?.scope || '').split(',').includes('activity:write'), // CIQ-208
  }
}

// The scope the rider granted, or '' for a connection made before CIQ-208 (read only).
async function stravaScope() {
  return String((await getSession())?.profile?.scope || '')
}

// The rider's Strava athlete id, for webhook events (CIQ-97). Connections made before CIQ-97
// don't have it: read it once from /athlete and keep it. A failure only delays it to next time.
async function ensureAccountId() {
  const s = await getSession()
  if (!s || s.accountId) return
  const st = riders.current()
  if (!st.store.setAccountId) return
  try {
    const me = await stravaFetch('/athlete')
    if (me?.id == null) return
    await st.store.setAccountId(String(me.id))
    s.accountId = String(me.id)
  } catch (e) {
    debugLog('[Strava] account id not saved yet:', e.message)
  }
}

// What Strava answers for a path as this rider: its HTTP status (200, 404, 401…), or 401 when
// Strava refuses the refresh token (access revoked). For checking a webhook event is real.
async function stravaStatus(pathname) {
  let token
  try {
    token = await getAccessToken()
  } catch (e) {
    if (e.revoked) return 401
    throw e
  }
  const res = await fetch(`${API_BASE}${pathname}`, { headers: { Authorization: `Bearer ${token}` } })
  return res.status
}

// Strava's terms (CIQ-40): when a rider ends our access, everything we got from Strava goes.
// That's their rides with source 'strava' (fitness in daily_metrics is recomputed from what's
// left the next time the app or the nightly job runs). Throws, so the tokens stay for a retry.
async function deleteStravaRides(db, userId) {
  if (!db || !userId) return
  const { error } = await db.from('activities').delete().eq('user_id', userId).eq('source', 'strava')
  if (error) throw new Error('Could not delete the rides saved from Strava. Try again')
}

// The rider revoked CadenceIQ at Strava: their Strava rides and the dead tokens go (the
// nightly job on a refused refresh token, the webhook on a deauthorization, CIQ-97).
async function forgetStravaRider(db, userId) {
  await deleteStravaRides(db, userId)
  await require('./stravaUpload.cjs').forgetSentRides(db, userId) // loaded here: it requires this file
  const { error } = await db.from('integration_tokens').delete().eq('user_id', userId).eq('provider', 'strava')
  if (error) throw new Error('Could not remove strava tokens')
}

// Deletes the rides saved from Strava, then revokes the app's access at Strava too, so
// disconnecting really disconnects.
async function disconnectStrava() {
  const token = (await getSession())?.accessToken
  const st = riders.current()
  if (st.store.kind === 'db') {
    await deleteStravaRides(getAdmin(), st.store.userId)
    await require('./stravaUpload.cjs').forgetSentRides(getAdmin(), st.store.userId)
  }
  await st.store.clear()
  st.session = null
  st.activityCache.clear()
  if (!token) return
  try {
    await fetch(DEAUTH_URL, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
  } catch (e) {
    debugLog('[Strava] deauthorize failed:', e.message)
  }
}

// ─── Activities ────────────────────────────────────────────────────────────────

// Errors carry .status (429 = Strava's rate limit, 404 = gone at Strava) for callers that care.
async function stravaFetch(pathname, params = {}) {
  const token = await getAccessToken()
  const url = new URL(`${API_BASE}${pathname}`)
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v))
  debugLog('[Strava fetch]', pathname.replace(/\d+/g, ':id'))
  const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 429) {
    throw Object.assign(new Error('Strava rate limit reached (100 requests per 15 min). Try again later'), { status: 429 })
  }
  if (!res.ok) throw Object.assign(upstreamError('Strava API', res.status, await res.text()), { status: res.status })
  return res.json()
}

// A request to Strava's API with the rider's token (uploads, CIQ-208): init as for fetch().
// Errors carry .status like stravaFetch's.
async function stravaRequest(pathname, init = {}) {
  const token = await getAccessToken()
  const res = await fetch(`${API_BASE}${pathname}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } })
  if (res.status === 429) {
    throw Object.assign(new Error('Strava rate limit reached. Try again in a few minutes'), { status: 429 })
  }
  if (!res.ok) throw Object.assign(upstreamError('Strava API', res.status, await res.text()), { status: res.status >= 500 ? 502 : res.status })
  return res.json()
}

// The rider whose Strava this request uses: { connected, userId } (userId null for the
// session file). Loading the session first fills in the local server's single rider.
async function currentRider() {
  const session = await getSession()
  const { store } = riders.current()
  return { connected: Boolean(session), userId: store.kind === 'db' ? store.userId : null }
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
// without a power meter. An indoor platform that synced the ride to Strava (CIQ-172) is named
// by the upload's file name or device; on an indoor ride, by its title too ('MyWhoosh - …').
function mapActivity(a, ftp, rideLoad, platforms, routes) {
  const type     = a.sport_type || a.type || 'Workout'
  const indoor   = type === 'VirtualRide' || Boolean(a.trainer)
  const platform = platforms.platformFromText(a.device_name, a.external_id, indoor ? a.name : null)
  const cycling  = CYCLING_TYPES.has(type)
  const measured = Boolean(a.device_watts)
  const avgPower = measured ? Math.round(a.average_watts || 0) : 0
  const np       = measured ? Math.round(a.weighted_average_watts || 0) : 0
  const load     = rideLoad({ seconds: a.moving_time || 0, normalizedPower: np || null, avgPower: avgPower || null, ftp, avgHr: a.average_heartrate || null })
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
    tss_method:       load.tssMethod,
    intensity_factor: load.intensityFactor,
    gear_id:          a.gear_id || null,
    trainer:          Boolean(a.trainer),
    device:           platforms.platformName(platform),
    // Where an outdoor ride went (CIQ-336), from Strava's summary line: shown only to the rider.
    route:            cycling && !indoor && !platform && a.map?.summary_polyline
      ? routes.routeFrom(routes.decodeRoute(a.map.summary_polyline)) : null,
  }
}

function epochOf(dateStr) {
  return Math.floor(new Date(`${dateStr}T00:00:00Z`).getTime() / 1000)
}

// For /api/activities. A day of margin each side because the range is in local dates
// and Strava filters by UTC; the calendar keys by each ride's own local date anyway.
// Per rider: riders.current().activityCache, `${start}|${end}|${ftp}` → { ts, activities }
const CACHE_TTL = 15 * 60 * 1000

async function getStravaActivities(start, end, ftp) {
  if (!(await getSession())) return { activities: [], connected: false }
  const key = `${start}|${end}|${JSON.stringify(ftp)}`
  const { activityCache } = riders.current()
  const hit = activityCache.get(key)
  if (hit && Date.now() - hit.ts < CACHE_TTL) return { activities: hit.activities, connected: true }
  const { rideLoad } = await loadTss()
  const platforms = await loadPlatforms()
  const routes = await loadRoutes()
  const after  = start ? epochOf(start) - 86400 : undefined
  const before = end ? epochOf(end) + 2 * 86400 : undefined
  const activities = (await fetchActivities(after, before))
    .map(a => mapActivity(a, ftp, rideLoad, platforms, routes))
    .filter(a => (!start || a.date >= start) && (!end || a.date <= end))
  activityCache.clear()
  activityCache.set(key, { ts: Date.now(), activities })
  return { activities, connected: true }
}

// For the history import: everything since a local date, mapped and scored.
async function getStravaHistory(since, ftp) {
  if (!(await getSession())) throw new Error('Not connected to Strava')
  await ensureAccountId()
  const { rideLoad } = await loadTss()
  const platforms = await loadPlatforms()
  const routes = await loadRoutes()
  return (await fetchActivities(epochOf(since) - 86400)).map(a => mapActivity(a, ftp, rideLoad, platforms, routes))
}

module.exports = {
  getAuthUrl,
  connectStrava,
  getStravaStatus,
  disconnectStrava,
  deleteStravaRides,
  forgetStravaRider,
  stravaStatus,
  refreshTokenRejected,
  getStravaActivities,
  getStravaHistory,
  mapActivity,
  stravaFetch,
  stravaRequest,
  stravaScope,
  currentRider,
}
