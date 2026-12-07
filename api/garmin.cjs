'use strict'

const { GarminConnect } = require('../node_modules/garmin-connect/dist/index.js')
const { fmtTime, metersToMiles, metersToFeet, inferIntensity, estTSS } = require('./utils.cjs')
const fs   = require('fs')
const path = require('path')

const SESSION_FILE = path.join(__dirname, '..', '.garmin-session.json')

// Module-level session state
let session     = null   // { client, name, connectedAt } — active session or null
let sessionOk   = false  // confirmed the token works at least once
let expiredName = null   // name from last expired session, for UI display
let lastSyncAt  = null   // ISO timestamp of most recent successful activity fetch

function isAuthError(err) {
  const status = err?.response?.status ?? err?.statusCode
  if (status === 401 || status === 403) return true
  const msg = String(err?.message || '').toLowerCase()
  return msg.includes('401') || msg.includes('403') ||
         msg.includes('unauthorized') || msg.includes('forbidden') ||
         msg.includes('not authenticated') || msg.includes('invalid token')
}

function persistSession() {
  if (!session) return
  try {
    const tokens = session.client.exportToken()
    fs.writeFileSync(SESSION_FILE, JSON.stringify({
      tokens,
      name: session.name,
      connectedAt: session.connectedAt,
    }))
  } catch (e) {
    console.warn('[Garmin] Could not persist session:', e.message)
  }
}

function clearPersistedSession() {
  try { if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE) } catch (_) {}
}

function markExpired() {
  expiredName = session?.name ?? expiredName
  session   = null
  sessionOk = false
  clearPersistedSession()
  console.warn('[Garmin] Session marked expired — user must reconnect')
}

// Lightweight probe — calls getUserProfile to confirm the token works.
async function probeSession() {
  if (!session) return false
  try {
    await session.client.getUserProfile()
    return true
  } catch {
    return false
  }
}

// ─── Startup: restore session from disk then validate async ────────────────────
;(async () => {
  try {
    if (!fs.existsSync(SESSION_FILE)) return
    const saved = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'))
    const client = new GarminConnect({})
    client.loadToken(saved.tokens.oauth1, saved.tokens.oauth2)
    session = { client, name: saved.name, connectedAt: saved.connectedAt }
    console.log('[Garmin] Session restored —', saved.name ?? 'unknown user')

    // Don't block server startup — validate in background
    const valid = await probeSession()
    if (valid) {
      sessionOk = true
      console.log('[Garmin] Session token verified OK')
    } else {
      markExpired()
    }
  } catch (e) {
    console.warn('[Garmin] Could not restore session:', e.message)
    session = null
  }
})()

// ─── Activity mapper ───────────────────────────────────────────────────────────

function mapActivity(a, ftp) {
  const dateStr = a.startTimeLocal ? a.startTimeLocal.substring(0, 10) : null
  if (!dateStr) return null

  const movingSecs = Math.round(a.movingDuration || a.duration || 0)
  if (movingSecs < 300) return null

  const avgPower = a.avgPower || 0
  const tss = a.trainingStressScore != null
    ? Math.round(a.trainingStressScore)
    : estTSS(movingSecs, avgPower, ftp)

  const ifVal = a.intensityFactor != null
    ? parseFloat(Number(a.intensityFactor).toFixed(3))
    : (ftp > 0 && avgPower > 0 ? parseFloat((avgPower / ftp).toFixed(3)) : null)

  const typeKey = a.activityType?.typeKey || 'cycling'
  let sport = typeKey
  let sportType = typeKey

  if (typeKey.includes('cycling') || typeKey === 'road_biking' || typeKey === 'gravel_cycling') {
    sport = 'cycling'
    sportType = typeKey
  } else if (typeKey.includes('run')) {
    sport = 'running'
    sportType = typeKey
  }

  const intensity = inferIntensity(avgPower || a.averageHR, ftp)

  return {
    id: `garmin_${a.activityId}`,
    source: 'garmin',
    name: a.activityName || 'Garmin Activity',
    sport,
    sport_type: sportType,
    date: dateStr,
    start_time: a.startTimeGMT ? new Date(a.startTimeGMT.replace(' ', 'T') + 'Z') : null,
    moving_time_s: movingSecs,
    duration: fmtTime(movingSecs),
    distance_mi: metersToMiles(a.distance || 0),
    elevation_ft: metersToFeet(a.elevationGain || 0),
    calories: a.calories || 0,
    cadence: a.averageBikingCadenceInRevPerMinute || a.averageRunningCadenceInStepsPerMinute || 0,
    heart_rate: a.averageHR || 0,
    avg_power: avgPower,
    intensity,
    est_tss: tss,
    intensity_factor: ifVal,
  }
}

// ─── Public API ────────────────────────────────────────────────────────────────

async function connectGarmin(username, password) {
  const client = new GarminConnect({})
  await client.login(username, password)
  const profile = await client.getUserProfile()
  session = {
    client,
    name: profile?.displayName || profile?.fullName || username,
    connectedAt: new Date().toISOString(),
  }
  sessionOk   = true
  expiredName = null  // clear any prior expired state
  persistSession()
  return { success: true, name: session.name, connectedAt: session.connectedAt }
}

async function getGarminStatus() {
  if (!session) {
    return { connected: false, expired: !!expiredName, name: expiredName ?? null, lastSyncAt }
  }
  return {
    connected: true,
    name: session.name,
    connectedAt: session.connectedAt,
    validating: !sessionOk,
    lastSyncAt,
  }
}

// Explicit probe endpoint — the UI calls this to re-check session health.
async function validateGarminSession() {
  if (!session) {
    return { connected: false, expired: !!expiredName, name: expiredName ?? null }
  }
  const valid = await probeSession()
  if (!valid) {
    markExpired()
    return { connected: false, expired: true, name: expiredName }
  }
  sessionOk = true
  return { connected: true, name: session.name, connectedAt: session.connectedAt }
}

function disconnectGarmin() {
  expiredName = null
  session     = null
  sessionOk   = false
  clearPersistedSession()
  return { success: true }
}

async function getGarminActivities(startDate, endDate, ftp = 260) {
  if (!session) {
    return { activities: [], connected: false, expired: !!expiredName }
  }

  // Garmin returns newest first; batch 100 and stop when past the date range.
  const allActivities = []
  let start = 0
  const limit = 100

  try {
    while (true) {
      const batch = await session.client.getActivities(start, limit)
      if (!batch || batch.length === 0) break

      for (const a of batch) {
        const dateStr = a.startTimeLocal?.substring(0, 10)
        if (!dateStr) continue
        if (endDate && dateStr > endDate) continue
        if (startDate && dateStr < startDate) {
          lastSyncAt = new Date().toISOString()
          return { activities: allActivities, connected: true, lastSyncAt }
        }
        const mapped = mapActivity(a, ftp)
        if (mapped) allActivities.push(mapped)
      }

      if (batch.length < limit) break
      start += limit
    }

    lastSyncAt = new Date().toISOString()
    sessionOk  = true  // at least one successful fetch confirms the session
    return { activities: allActivities, connected: true, lastSyncAt }

  } catch (err) {
    if (isAuthError(err)) {
      console.warn('[Garmin] Auth error fetching activities — marking expired:', err.message)
      markExpired()
      return { activities: [], connected: false, expired: true }
    }
    // Non-auth error (network, rate-limit, etc.) — don't blow up the whole response
    console.error('[Garmin] Error fetching activities:', err.message)
    return { activities: [], connected: true, error: err.message }
  }
}

module.exports = {
  connectGarmin,
  getGarminStatus,
  validateGarminSession,
  disconnectGarmin,
  getGarminActivities,
}
