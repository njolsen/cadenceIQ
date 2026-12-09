'use strict'

require('dotenv').config()

const fs        = require('fs')
const path      = require('path')
const express   = require('express')
const cors      = require('cors')
const fetch     = require('node-fetch')
const { getZwiftActivities, getZwiftStatus }                                        = require('./zwift.cjs')
const { saveUpload, getUploadedActivities }                                        = require('./uploads.cjs')
const { connectGarmin, getGarminStatus, disconnectGarmin, getGarminActivities }    = require('./garmin.cjs')
const { getAuthUrl, connectWhoop, getWhoopStatus, disconnectWhoop,
        getLatestRecovery, getLatestSleep, getWhoopActivities,
        getWhoopHistory, getWhoopDays }                                              = require('./whoop.cjs')
const { getAuthUrl: getStravaAuthUrl, connectStrava, getStravaStatus, disconnectStrava,
        getStravaActivities, getStravaHistory }                                      = require('./strava.cjs')
const { createState, takeState }                                                    = require('./oauthState.cjs')
const { getAdmin, userFromRequest }                                                 = require('./supabaseAdmin.cjs')
const { debugLog }                                                                  = require('./utils.cjs')

const app  = express()
const PORT = 3001
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173'

app.use(cors({ origin: FRONTEND_ORIGIN }))
app.use(express.json())

// ─── Merge helpers ─────────────────────────────────────────────────────────────

function indexByDate(activities) {
  const byDate = {}
  for (const act of activities) {
    if (!act.date) continue
    ;(byDate[act.date] ??= []).push(act)
  }
  for (const date of Object.keys(byDate)) {
    byDate[date].sort((a, b) => b.moving_time_s - a.moving_time_s)
  }
  return byDate
}

// ─── Activities (Zwift + Garmin + Whoop + uploads + Strava) ──────────────────────────────────────
// Parsing 500+ FIT files is slow on a cold start. We deduplicate concurrent
// requests so only one parse runs at a time, and cache the result for 5 min.

const ACTIVITY_CACHE_TTL = 30 * 60 * 1000
let activityCache = null   // { key, data, ts } — key is range + FTP, since TSS depends on FTP
const activityInFlight = new Map()  // key → shared Promise while a parse is running

// Every source's activities for a date range, unmerged. A failing Whoop or Strava leaves the
// other sources showing. Strava is optional: the app imports it on its own (CIQ-12).
async function fetchSources(start, end, ftp, { strava = true } = {}) {
  const soft = name => err => {
    console.error(`/api/activities ${name} error:`, err.message)
    return { activities: [], connected: true, error: err.message }
  }
  const [zwift, garmin, whoop, uploads, stravaResult] = await Promise.all([
    getZwiftActivities(start, end, ftp),
    getGarminActivities(start, end, ftp),
    getWhoopActivities(start ?? '2020-01-01', end ?? new Date().toISOString().substring(0, 10)).catch(soft('whoop')),
    getUploadedActivities(start, end, ftp),
    strava ? getStravaActivities(start, end, ftp).catch(soft('strava')) : { activities: [], connected: false },
  ])
  return { zwift, garmin, whoop, uploads, strava: stravaResult }
}

async function buildActivities(start, end, ftp) {
  const r = await fetchSources(start, end, ftp)
  const all = [...r.zwift.activities, ...r.garmin.activities, ...r.whoop.activities, ...r.uploads.activities, ...r.strava.activities]
  const { mergeActivities } = await import('../src/lib/mergeActivities.js')
  const merged = mergeActivities(all)  // one ride recorded by several sources counts once
  return {
    byDate: indexByDate(merged),
    meta: {
      merged: all.length - merged.length,
      zwift:  { count: r.zwift.activities.length, dir: r.zwift.dir, error: r.zwift.error },
      garmin: { connected: r.garmin.connected, count: r.garmin.activities.length },
      whoop:  { connected: r.whoop.connected,  count: r.whoop.activities.length, error: r.whoop.error },
      uploads: { count: r.uploads.activities.length },
      strava: { connected: r.strava.connected, count: r.strava.activities.length, error: r.strava.error },
      ftp,
    },
  }
}

app.get('/api/activities', async (req, res) => {
  const { start, end, ftp: ftpStr } = req.query
  const ftp = parseInt(ftpStr, 10) || null  // no FTP → duration estimates

  const key = `${start}|${end}|${ftp}`

  if (activityCache?.key === key && Date.now() - activityCache.ts < ACTIVITY_CACHE_TTL) {
    return res.json(activityCache.data)
  }

  if (!activityInFlight.has(key)) {
    activityInFlight.set(key, buildActivities(start, end, ftp)
      .then(data => { activityCache = { key, data, ts: Date.now() }; return data })
      .finally(() => activityInFlight.delete(key)))
  }

  try {
    res.json(await activityInFlight.get(key))
  } catch (err) {
    console.error('/api/activities error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// The sources only this computer can read (Zwift files, Garmin, Whoop workouts, uploaded
// .fit files), unmerged, for the app to save to the activities table (CIQ-66). Each has
// `source` and `external_id` (its id in that source). Strava is saved by its own import.
app.get('/api/activities/local', async (req, res) => {
  const { start, end, ftp: ftpStr } = req.query
  const ftp = parseInt(ftpStr, 10) || null
  try {
    const r = await fetchSources(start, end, ftp, { strava: false })
    const activities = [...r.zwift.activities, ...r.garmin.activities, ...r.whoop.activities, ...r.uploads.activities]
      .map(a => ({ ...a, external_id: String(a.id).slice(a.source.length + 1) })) // 'zwift_<file>' → '<file>'
    res.json({ activities })
  } catch (err) {
    console.error('/api/activities/local error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// A .fit file sent as the raw request body. Saved to data/uploads/ and scored with the
// shared formula; the activity cache is cleared so the next load includes it.
app.post('/api/activities/upload', express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
  const ftp = parseInt(req.query.ftp, 10) || null
  try {
    const result = await saveUpload(req.body, ftp)
    if (!result.duplicate) activityCache = null
    res.json(result)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

app.get('/api/zwift/status', (_req, res) => {
  res.json(getZwiftStatus())
})

// ─── Garmin ────────────────────────────────────────────────────────────────────

app.post('/api/garmin/connect', async (req, res) => {
  const { username, password } = req.body || {}
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password required' })
  }
  try {
    res.json(await connectGarmin(username, password))
  } catch (err) {
    console.error('/api/garmin/connect error:', err.message)
    res.status(401).json({ error: err.message || 'Login failed' })
  }
})

app.get('/api/garmin/status', async (_req, res) => {
  try { res.json(await getGarminStatus()) }
  catch (err) { res.status(500).json({ error: err.message }) }
})

app.post('/api/garmin/disconnect', (_req, res) => {
  disconnectGarmin()
  res.json({ success: true })
})

// ─── Strava ────────────────────────────────────────────────────────────────────

// The app asks for the login link with the rider's Supabase session (Authorization: Bearer),
// so the tokens can be saved for that rider. Required when tokens go to the database.
async function startOAuth(provider, authUrlFor, req, res) {
  try {
    const userId = await userFromRequest(req)
    if (getAdmin() && !userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
    res.json({ url: authUrlFor(createState(provider, userId)) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
}

app.post('/api/strava/connect', (req, res) => startOAuth('strava', getStravaAuthUrl, req, res))

// Strava redirects back with ?code, ?state and the granted ?scope (or ?error=access_denied).
app.get('/auth/strava/callback', async (req, res) => {
  const { code, state, scope, error } = req.query
  debugLog('[Strava callback] code received:', Boolean(code), 'error:', error || 'none')
  if (error || !code) {
    return res.redirect(`${FRONTEND_ORIGIN}/athlete?strava_error=${encodeURIComponent(error === 'access_denied' ? 'Strava access was declined' : 'Strava login failed')}`)
  }
  const started = takeState('strava', state)
  if (!started) return res.redirect(`${FRONTEND_ORIGIN}/athlete?strava_error=${encodeURIComponent('Strava login expired or was not started here. Try again')}`)
  try {
    await connectStrava(code, scope, started.userId)
    activityCache = null
    res.redirect(`${FRONTEND_ORIGIN}/athlete?strava=connected`)
  } catch (err) {
    console.error('/auth/strava/callback error:', err.message)
    res.redirect(`${FRONTEND_ORIGIN}/athlete?strava_error=${encodeURIComponent(err.message)}`)
  }
})

app.get('/api/strava/status', async (_req, res) => {
  try {
    res.json(await getStravaStatus())
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/strava/disconnect', async (_req, res) => {
  try {
    await disconnectStrava()
    activityCache = null
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Every activity since ?since=YYYY-MM-DD, scored with ?ftp=, for the app to save to the database.
app.get('/api/strava/history', async (req, res) => {
  const since = /^\d{4}-\d{2}-\d{2}$/.test(req.query.since || '') ? req.query.since : null
  if (!since) return res.status(400).json({ error: 'since=YYYY-MM-DD required' })
  const ftp = parseInt(req.query.ftp, 10) || null
  try {
    res.json({ activities: await getStravaHistory(since, ftp) })
  } catch (err) {
    console.error('/api/strava/history error:', err.message)
    res.status(502).json({ error: err.message })
  }
})

// ─── Whoop OAuth ───────────────────────────────────────────────────────────────

app.post('/api/whoop/connect', (req, res) => startOAuth('whoop', getAuthUrl, req, res))

// Whoop redirects back here with ?code and ?state (or ?error).
app.get('/auth/whoop/callback', async (req, res) => {
  const { code, state, error } = req.query
  debugLog('[Whoop callback] code received:', Boolean(code), 'error:', error || 'none')
  if (error || !code) {
    return res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent(error === 'access_denied' ? 'Whoop access was declined' : 'Whoop login failed')}`)
  }
  const started = takeState('whoop', state)
  if (!started) return res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent('Whoop login expired or was not started here. Try again')}`)
  try {
    await connectWhoop(code, started.userId)
    debugLog('[Whoop callback] session stored')
    activityCache = null
    res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop=connected`)
  } catch (err) {
    console.error('/auth/whoop/callback error:', err.message)
    res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent(err.message)}`)
  }
})

// ─── Whoop data ────────────────────────────────────────────────────────────────

app.get('/api/whoop/status', async (_req, res) => {
  try {
    res.json(await getWhoopStatus())
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.get('/api/whoop/recovery', async (_req, res) => {
  try {
    // Sleep failing shouldn't hide recovery: report sleep as missing instead.
    const [recovery, sleep] = await Promise.all([
      getLatestRecovery(),
      getLatestSleep().catch(err => {
        console.error('/api/whoop/recovery sleep error:', err.message)
        return { sleep: null, sleepTrend: null, wakeTime: null }
      }),
    ])
    res.json({ ...recovery, ...sleep })
  } catch (err) {
    console.error('/api/whoop/recovery error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/whoop/disconnect', async (_req, res) => {
  try {
    await disconnectWhoop()
    activityCache = null
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// One row per day since ?since=YYYY-MM-DD, for the app to save to recovery_days.
app.get('/api/whoop/days', async (req, res) => {
  const since = /^\d{4}-\d{2}-\d{2}$/.test(req.query.since || '') ? req.query.since : null
  if (!since) return res.status(400).json({ error: 'since=YYYY-MM-DD required' })
  try {
    res.json({ days: await getWhoopDays(since) })
  } catch (err) {
    console.error('/api/whoop/days error:', err.message)
    res.status(502).json({ error: err.message })
  }
})

app.get('/api/whoop/history', async (req, res) => {
  const days = parseInt(req.query.days || '180', 10)
  try {
    res.json(await getWhoopHistory(days))
  } catch (err) {
    console.error('/api/whoop/history error:', err.message)
    res.json({ recovery: [], sleep: [] })
  }
})

// ─── Legacy workouts file (one-time import, CIQ-9) ─────────────────────────────
// The old local Mac version saved calendar items to data/user-workouts.json. The app reads
// it once, saves the items to the database, then marks it imported (renamed, never deleted).
// Its contents are personal data: never log them.

const LEGACY_WORKOUTS_FILE   = path.join(__dirname, '..', 'data', 'user-workouts.json')
const LEGACY_WORKOUTS_DONE   = path.join(__dirname, '..', 'data', 'user-workouts.imported.json')

app.get('/api/legacy/user-workouts', (_req, res) => {
  if (!fs.existsSync(LEGACY_WORKOUTS_FILE)) return res.json({})
  try {
    res.json(JSON.parse(fs.readFileSync(LEGACY_WORKOUTS_FILE, 'utf8')))
  } catch {
    res.status(500).json({ error: 'data/user-workouts.json is not valid JSON' })
  }
})

app.post('/api/legacy/user-workouts/imported', (_req, res) => {
  try {
    if (fs.existsSync(LEGACY_WORKOUTS_FILE)) fs.renameSync(LEGACY_WORKOUTS_FILE, LEGACY_WORKOUTS_DONE)
    res.json({ ok: true })
  } catch {
    res.status(500).json({ error: 'Could not mark data/user-workouts.json as imported' })
  }
})

// ─── BikeReg ───────────────────────────────────────────────────────────────────

const BIKEREG_CACHE     = new Map()
const BIKEREG_CACHE_TTL = 30 * 60 * 1000

const CYCLING_TYPES = new Set([
  'Road Race', 'Criterium', 'Time Trial', 'Gran Fondo',
  'Mountain Bike', 'Cyclocross', 'Track', 'Gravel',
])

// Priority order: more specific types win over generic Road Race
const TYPE_PRIORITY = [
  'Criterium', 'Time Trial', 'Cyclocross', 'Gran Fondo',
  'Gravel', 'Mountain Bike', 'Track', 'Road Race',
]

function parseNetDate(d) {
  const m = (d ?? '').match(/\/Date\((\d+)/)
  return m ? new Date(parseInt(m[1])).toISOString().substring(0, 10) : null
}

function mapEventType(types) {
  if (!types?.length) return 'Other'
  for (const t of TYPE_PRIORITY) {
    if (types.includes(t)) return t
  }
  return CYCLING_TYPES.has(types[0]) ? types[0] : 'Other'
}

function seriesDates(e) {
  const startStr = parseNetDate(e.EventDate)
  const endStr   = parseNetDate(e.EventEndDate)
  if (!endStr || startStr === endStr) return null   // single-day event

  // Collect unique race dates from all category slots
  const dateSet = new Set()
  for (const cat of e.Categories ?? []) {
    for (const d of cat.CategoryDates ?? []) {
      const p = parseNetDate(d)
      if (p) dateSet.add(p)
    }
  }
  const dates = Array.from(dateSet).sort()
  return dates.length > 1 ? dates : null  // only expand if we got real individual dates
}

app.get('/api/bikereg/search', async (req, res) => {
  const region = (req.query.region || 'Northeast').trim()
  const cached = BIKEREG_CACHE.get(region)
  if (cached && Date.now() - cached.ts < BIKEREG_CACHE_TTL) {
    return res.json(cached.data)
  }
  try {
    const url  = `https://www.bikereg.com/api/search?region=${encodeURIComponent(region)}&format=json`
    const resp = await fetch(url)
    if (!resp.ok) throw new Error(`BikeReg returned ${resp.status}`)
    const raw  = await resp.json()

    const events = []
    for (const e of raw.MatchingEvents ?? []) {
      if (!e.EventTypes?.some(t => CYCLING_TYPES.has(t))) continue
      const base = {
        name:      e.EventName,
        location:  [e.EventCity, e.EventState].filter(Boolean).join(', '),
        eventType: mapEventType(e.EventTypes),
        url:       e.EventUrl || (e.EventPermalink ? `https://www.bikereg.com${e.EventPermalink}` : null),
        status:    'open',
      }
      const dates = seriesDates(e)
      if (dates) {
        dates.forEach((date, i) => events.push({ ...base, id: `${e.EventId}-${i}`, date, isSeries: true, seriesTotal: dates.length }))
      } else {
        const date = parseNetDate(e.EventDate)
        if (date) events.push({ ...base, id: String(e.EventId), date })
      }
    }

    events.sort((a, b) => a.date.localeCompare(b.date))
    const result = { events, region }
    BIKEREG_CACHE.set(region, { data: result, ts: Date.now() })
    res.json(result)
  } catch (err) {
    console.error('/api/bikereg/search error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`CadenceIQ API  →  http://localhost:${PORT}`)
  console.log(getAdmin()
    ? '  Whoop / Strava tokens: database (integration_tokens), shared with the nightly sync'
    : '  Whoop / Strava tokens: local session files (set SUPABASE_URL + SUPABASE_SECRET_KEY for the nightly sync)')
  if (!process.env.WHOOP_CLIENT_ID) {
    console.warn('  ⚠  WHOOP_CLIENT_ID not set — Whoop OAuth will not work')
    console.warn('     Copy .env.example → .env and fill in your credentials')
  }
})
