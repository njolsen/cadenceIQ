'use strict'

// Garmin Connect, the official API (CIQ-39): OAuth 2.0 with PKCE to connect, then Garmin
// pushes each new activity to us (garminPush.cjs). Starter access is push-only: no history,
// so rides arrive from the day the rider connects.
//
// Needs GARMIN_CLIENT_ID / GARMIN_CLIENT_SECRET (server only; the secret never reaches the
// browser). The PKCE verifier is derived from the login's nonce cookie (oauthState.cjs), so
// nothing is kept on the server between connect and callback.
//
// Tokens: integration_tokens, provider 'garmin', account_id = Garmin's user id (push
// notifications name the rider by it). Access tokens last a day; every refresh returns a new
// refresh token (rotation, like Whoop), so refreshes go through freshAccessToken().

const crypto = require('crypto')
const path   = require('path')
const { fmtTime, metersToMiles, metersToFeet, loadTss, loadEfforts, loadRoutes, debugLog, upstreamError } = require('./utils.cjs')
const { freshAccessToken } = require('./tokenStore.cjs')
const { riderStates } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { pkceVerifier } = require('./oauthState.cjs')

const AUTH_URL  = 'https://connect.garmin.com/oauth2Confirm'
const TOKEN_URL = 'https://diauth.garmin.com/di-oauth2-service/oauth/token'
const API_BASE  = 'https://apis.garmin.com'
const USER_ID_PATH      = '/partner-gateway/rest/user/id'
const PERMISSIONS_PATH  = '/partner-gateway/rest/user/permissions'
const REGISTRATION_PATH = '/partner-gateway/rest/user/registration'
const EXPIRY_MARGIN_S = 600 // Garmin asks for at least 10 minutes' margin before expiry

const SESSION_FILE = path.join(__dirname, '..', '.garmin-oauth-session.json')
const DB_CACHE_MS  = 60 * 1000

const riders = riderStates('garmin', SESSION_FILE)

async function getSession() {
  const st = riders.current()
  if (st.session === undefined || (st.store.kind === 'db' && Date.now() - st.readAt > DB_CACHE_MS)) {
    st.session = await st.store.load()
    st.readAt = Date.now()
  }
  return st.session
}

// ─── OAuth 2.0 + PKCE ──────────────────────────────────────────────────────────

const getClientId     = () => process.env.GARMIN_CLIENT_ID
const getClientSecret = () => process.env.GARMIN_CLIENT_SECRET
const getRedirectUri  = () => process.env.GARMIN_REDIRECT_URI || 'http://localhost:3001/auth/garmin/callback'
const configured      = () => Boolean(getClientId() && getClientSecret())

const challengeFor = verifier => crypto.createHash('sha256').update(verifier).digest('base64url')

// state + nonce come from oauthState.cjs (startOAuth in server.cjs).
function getAuthUrl(state, nonce) {
  if (!configured()) throw new Error('GARMIN_CLIENT_ID / GARMIN_CLIENT_SECRET not set')
  const params = new URLSearchParams({
    response_type:         'code',
    client_id:             getClientId(),
    code_challenge:        challengeFor(pkceVerifier(nonce)),
    code_challenge_method: 'S256',
    redirect_uri:          getRedirectUri(),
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
    const err = upstreamError('Garmin token error', res.status, await res.text())
    // A refused refresh token (400/401) means the rider's access is gone.
    if (body.grant_type === 'refresh_token' && (res.status === 400 || res.status === 401)) err.revoked = true
    throw err
  }
  return res.json()
}

const tokensFrom = (data, previousRefresh, now = Date.now()) => ({
  accessToken:  data.access_token,
  refreshToken: data.refresh_token || previousRefresh,
  expiresAt:    now + Math.max(0, (Number(data.expires_in) || 0) - EXPIRY_MARGIN_S) * 1000,
})

async function garminFetch(pathname, { token, method = 'GET' } = {}) {
  const res = await fetch(`${API_BASE}${pathname}`, { method, headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) {
    const err = upstreamError('Garmin API', res.status, await res.text())
    err.status = res.status
    throw err
  }
  return res.status === 204 ? null : res.json().catch(() => null)
}

const permissionsOf = body => (Array.isArray(body?.permissions) ? body.permissions.map(String) : [])

// The callback: code → tokens → Garmin's user id and what the rider agreed to share. One
// Garmin account belongs to one CadenceIQ rider (pushes are matched by Garmin's user id).
// nonce: from the login's cookie, to rebuild the PKCE verifier. Run as the rider (asRider).
async function connectGarmin(code, nonce, { db = getAdmin() } = {}) {
  const st = riders.current()
  if (st.store.kind === 'db' && !st.store.userId) throw new Error('Sign in to CadenceIQ before connecting Garmin')
  const data = await tokenRequest({
    grant_type:    'authorization_code',
    code,
    code_verifier: pkceVerifier(nonce),
    redirect_uri:  getRedirectUri(),
  })
  const tokens = tokensFrom(data)
  const me = await garminFetch(USER_ID_PATH, { token: tokens.accessToken })
  const accountId = me?.userId != null ? String(me.userId) : null
  if (!accountId) throw new Error('Garmin didn’t say which account this is. Try again')
  if (db && st.store.kind === 'db') {
    const { data: others, error } = await db.from('integration_tokens').select('user_id')
      .eq('provider', 'garmin').eq('account_id', accountId).neq('user_id', st.store.userId)
    if (error) throw new Error('Could not check the Garmin account')
    if (others.length) throw new Error('This Garmin account is already connected to another CadenceIQ rider')
  }
  const permissions = permissionsOf(await garminFetch(PERMISSIONS_PATH, { token: tokens.accessToken }).catch(() => null))
  st.session = { ...tokens, profile: { permissions }, connectedAt: new Date().toISOString(), accountId }
  st.readAt = Date.now()
  await st.store.save(st.session)
  return { permissions }
}

// Parallel requests share one refresh per rider (the refresh token rotates).
async function getAccessToken() {
  const current = await getSession()
  if (!current) throw new Error('Not connected to Garmin')
  if (Date.now() < current.expiresAt) return current.accessToken
  const st = riders.current()
  st.refreshing ??= freshAccessToken(st.store, current, async refreshToken =>
    tokensFrom(await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }), refreshToken))
    .finally(() => { st.refreshing = null })
  st.session = await st.refreshing
  return st.session.accessToken
}

const { canExportHealth, healthOn } = require('./garminHealth.cjs')
const canExportActivities = session => (session?.profile?.permissions ?? []).includes('ACTIVITY_EXPORT')

async function getGarminStatus() {
  const s = await getSession()
  if (!s) return { connected: false, configured: configured() }
  return {
    connected:   true,
    configured:  configured(),
    name:        'Garmin Connect',
    connectedAt: s.connectedAt ?? null,
    activities:  canExportActivities(s), // false: the rider turned off activity sharing at Garmin
    // The watch as a wearable (CIQ-177): healthApi = our app has Garmin's health summaries on
    // (GARMIN_HEALTH); health = this rider shares health data with us.
    healthApi:   healthOn(),
    health:      canExportHealth(s),
  }
}

// The rider's permissions as Garmin has them now (after a permissions push), saved on the row.
// → { status: 200, permissions } or { status } when Garmin refused (401: access gone).
async function refreshPermissions() {
  let token
  try {
    token = await getAccessToken()
  } catch (e) {
    if (e.revoked) return { status: 401 }
    throw e
  }
  try {
    const permissions = permissionsOf(await garminFetch(PERMISSIONS_PATH, { token }))
    const st = riders.current()
    st.session = { ...st.session, profile: { ...(st.session?.profile ?? {}), permissions } }
    if (st.store.setProfile) await st.store.setProfile(st.session.profile)
    return { status: 200, permissions }
  } catch (e) {
    if (e.status) return { status: e.status }
    throw e
  }
}

// Is our access to this rider's Garmin account still alive? 200 yes, 401 no (for checking a
// deregistration push before deleting anything).
async function registrationStatus() {
  let token
  try {
    token = await getAccessToken()
  } catch (e) {
    if (e.revoked) return 401
    throw e
  }
  const res = await fetch(`${API_BASE}${USER_ID_PATH}`, { headers: { Authorization: `Bearer ${token}` } })
  return res.status
}

// Everything we got from Garmin goes: the rides saved from it, then the tokens. Throws, so the
// tokens stay for a retry when the rides couldn't be deleted.
async function forgetGarminRider(db, userId) {
  const rides = await db.from('activities').delete().eq('user_id', userId).eq('source', 'garmin')
  if (rides.error) throw new Error('Could not delete the rides saved from Garmin. Try again')
  // The watch's health days (CIQ-177) go too: Garmin data isn't kept once access ends.
  const days = await db.from('recovery_days').delete().eq('user_id', userId).eq('source', 'garmin')
  if (days.error) throw new Error('Could not delete the health days saved from Garmin. Try again')
  const tokens = await db.from('integration_tokens').delete().eq('user_id', userId).eq('provider', 'garmin')
  if (tokens.error) throw new Error('Could not remove garmin tokens')
}

// Disconnect (and Delete my account): Garmin requires the registration to be deleted at
// Garmin first, then our copy goes.
async function disconnectGarmin() {
  const st = riders.current()
  const session = await getSession()
  if (session) {
    try {
      await garminFetch(REGISTRATION_PATH, { token: await getAccessToken(), method: 'DELETE' })
    } catch (e) {
      debugLog('[Garmin] deregistration failed:', e.message) // our side still goes
    }
  }
  if (st.store.kind === 'db' && st.store.userId) await forgetGarminRider(getAdmin(), st.store.userId)
  else await st.store.clear()
  st.session = null
}

// ─── Activities (from pushes) ──────────────────────────────────────────────────

// Garmin's activity types that are rides. Anything with BIKING / CYCLING in it counts too.
const INDOOR = new Set(['INDOOR_CYCLING', 'VIRTUAL_RIDE'])
const isRide = type => /CYCLING|BIKING|VIRTUAL_RIDE|BMX|HANDCYCLING/.test(type)

// Normalized power from timestamped samples (Garmin's smart recording isn't every second):
// each reading holds until the next one, then a 30 s rolling average and the 4th-power mean.
function normalizedPower(samples) {
  const pts = (samples ?? [])
    .filter(s => Number.isFinite(s?.startTimeInSeconds) && Number.isFinite(s?.powerInWatts))
    .sort((a, b) => a.startTimeInSeconds - b.startTimeInSeconds)
  if (pts.length < 2) return { np: 0, avg: 0 }
  const perSecond = []
  for (let i = 0; i < pts.length - 1; i++) {
    const gap = Math.min(pts[i + 1].startTimeInSeconds - pts[i].startTimeInSeconds, 10) // a pause isn't riding
    for (let k = 0; k < gap; k++) perSecond.push(pts[i].powerInWatts)
  }
  if (perSecond.length < 30) return { np: 0, avg: 0 }
  const avg = perSecond.reduce((s, p) => s + p, 0) / perSecond.length
  let win = 0, sum4 = 0, n = 0
  for (let i = 0; i < perSecond.length; i++) {
    win += perSecond[i] - (i >= 30 ? perSecond[i - 30] : 0)
    if (i >= 29) { const a = win / 30; sum4 += a ** 4; n++ }
  }
  return { np: Math.round((sum4 / n) ** 0.25), avg: Math.round(avg) }
}

// A Garmin activity summary (an `activities` push, or the `summary` of an `activityDetails`
// push, with its samples) → the API's activity shape (lib/activityRows.js turns it into a row).
// Field names follow Garmin's Activity API; anything missing is left empty, never guessed.
// efforts: src/lib/bestEfforts.js, to keep the ride's best efforts from its samples (CIQ-146).
function mapActivity(summary, { samples, ftp, rideLoad, efforts = null, routes = null }) {
  const a = summary ?? {}
  const id = a.activityId ?? a.summaryId
  if (id == null || !Number.isFinite(a.startTimeInSeconds)) return null
  const type    = String(a.activityType || 'OTHER').toUpperCase()
  const seconds = Math.round(a.durationInSeconds || 0)
  const moving  = Math.round(a.movingDurationInSeconds || seconds)
  const { np, avg } = normalizedPower(samples)
  const avgPower = Math.round(a.averagePowerInWatts || avg || 0)
  const load = rideLoad({ seconds: moving, normalizedPower: np || null, avgPower: avgPower || null, ftp, avgHr: a.averageHeartRateInBeatsPerMinute || null })
  const offset = Number(a.startTimeOffsetInSeconds) || 0
  return {
    id:               `garmin_${id}`,
    external_id:      String(id),
    source:           'garmin',
    name:             a.activityName || (isRide(type) ? 'Ride' : type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, ' ')),
    sport:            isRide(type) ? 'cycling' : type.includes('RUNNING') ? 'running' : 'other',
    sport_type:       type.toLowerCase(),
    date:             new Date((a.startTimeInSeconds + offset) * 1000).toISOString().substring(0, 10), // the rider's local date
    start_time:       new Date(a.startTimeInSeconds * 1000).toISOString(),
    moving_time_s:    moving,
    elapsed_time_s:   seconds,
    duration:         fmtTime(moving),
    distance_m:       a.distanceInMeters || 0,
    distance_mi:      a.distanceInMeters ? +metersToMiles(a.distanceInMeters) : 0,
    elevation_m:      a.totalElevationGainInMeters || 0,
    elevation_ft:     a.totalElevationGainInMeters ? Math.round(metersToFeet(a.totalElevationGainInMeters)) : 0,
    calories:         Math.round(a.activeKilocalories || 0),
    cadence:          Math.round(a.averageBikeCadenceInRoundsPerMinute || 0),
    heart_rate:       Math.round(a.averageHeartRateInBeatsPerMinute || 0),
    max_hr:           Math.round(a.maxHeartRateInBeatsPerMinute || 0),
    avg_power:        avgPower,
    normalized_power: np,
    est_tss:          load.tss,
    tss_estimated:    load.tssEstimated,
    tss_method:       load.tssMethod,
    intensity_factor: load.intensityFactor,
    trainer:          INDOOR.has(type),
    device:           a.deviceName ? String(a.deviceName).slice(0, 80) : null, // Garmin's attribution names it
    // Where it went (CIQ-247), from a details push's samples. Indoor positions are made-up places.
    route:            routes && !INDOOR.has(type)
      ? routes.routeFrom((samples ?? []).map(s => [s?.latitudeInDegree, s?.longitudeInDegree]))
      : null,
    best_efforts:     efforts && samples?.length
      ? efforts.bestEfforts(efforts.perSecond(samples.map(s => ({ t: s?.startTimeInSeconds, w: s?.powerInWatts }))))
      : null,
  }
}

// The pushed activities (a list of summaries, or of { summary, samples } details) as API
// activities, scored at the rider's FTP.
async function activitiesFromPush(items, ftp) {
  const { rideLoad } = await loadTss()
  const efforts = await loadEfforts()
  const routes = await loadRoutes()
  return (items ?? [])
    .map(item => (item?.summary ? mapActivity({ ...item.summary, activityId: item.activityId ?? item.summary.activityId }, { samples: item.samples, ftp, rideLoad, efforts, routes })
                                : mapActivity(item, { ftp, rideLoad })))
    .filter(Boolean)
}

module.exports = {
  getAuthUrl,
  connectGarmin,
  getGarminStatus,
  disconnectGarmin,
  forgetGarminRider,
  refreshPermissions,
  registrationStatus,
  canExportActivities,
  activitiesFromPush,
  mapActivity,
  normalizedPower,
  challengeFor,
  tokensFrom,
  configured,
}
