'use strict'

require('dotenv').config()

const express   = require('express')
const cors      = require('cors')
const fetch     = require('node-fetch')
const fs        = require('fs')
const path      = require('path')
const { getZwiftActivities, parseFitBuffer }                                        = require('./zwift.cjs')
const { connectGarmin, getGarminStatus, validateGarminSession, disconnectGarmin, getGarminActivities } = require('./garmin.cjs')
const { getAuthUrl, connectWhoop, getWhoopStatus, disconnectWhoop,
        getLatestRecovery, getLatestSleep, getWhoopActivities,
        getWhoopHistory }                                                            = require('./whoop.cjs')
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

// ─── Activities (Zwift + Garmin + Whoop) ──────────────────────────────────────
// Parsing 500+ FIT files is slow on a cold start. We deduplicate concurrent
// requests so only one parse runs at a time, and cache the result for 5 min.

const ACTIVITY_CACHE_TTL = 30 * 60 * 1000
let activityCache = null   // { data, ts }
let activityInFlight = null  // shared Promise while a parse is running

async function buildActivities(start, end, ftp) {
  // Each source resolves independently — one failing never blocks the others.
  const [zwiftResult, garminResult, whoopResult] = await Promise.all([
    getZwiftActivities(start, end, ftp).catch(err => ({ activities: [], error: err.message })),
    getGarminActivities(start, end, ftp).catch(err => ({ activities: [], connected: false, error: err.message })),
    getWhoopActivities(start ?? '2020-01-01', end ?? new Date().toISOString().substring(0, 10), ftp).catch(err => ({ activities: [], connected: false, error: err.message })),
  ])
  const all = [...zwiftResult.activities, ...garminResult.activities, ...whoopResult.activities]
  return {
    byDate: indexByDate(all),
    meta: {
      zwift:  { count: zwiftResult.activities.length, dir: zwiftResult.dir, error: zwiftResult.error },
      garmin: { connected: garminResult.connected, count: garminResult.activities.length },
      whoop:  { connected: whoopResult.connected,  count: whoopResult.activities.length },
      ftp,
    },
  }
}

app.get('/api/activities', async (req, res) => {
  const { start, end, ftp: ftpStr } = req.query
  const ftp = parseInt(ftpStr || '260', 10)

  if (activityCache && Date.now() - activityCache.ts < ACTIVITY_CACHE_TTL) {
    return res.json(activityCache.data)
  }

  if (!activityInFlight) {
    activityInFlight = buildActivities(start, end, ftp)
      .then(data => { activityCache = { data, ts: Date.now() }; return data })
      .finally(() => { activityInFlight = null })
  }

  try {
    res.json(await activityInFlight)
  } catch (err) {
    console.error('/api/activities error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Garmin ────────────────────────────────────────────────────────────────────

app.post('/api/garmin/connect', async (req, res) => {
  const { username, password } = req.body || {}
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password required' })
  }
  try {
    const result = await connectGarmin(username, password)
    // Bust the activity cache so fresh rides appear immediately after reconnect
    activityCache    = null
    activityInFlight = null
    res.json(result)
  } catch (err) {
    console.error('/api/garmin/connect error:', err.message)
    res.status(401).json({ error: err.message || 'Login failed' })
  }
})

app.get('/api/garmin/status', async (_req, res) => {
  try { res.json(await getGarminStatus()) }
  catch (err) { res.status(500).json({ error: err.message }) }
})

// Explicit token probe — confirms the session token still works right now.
app.get('/api/garmin/validate', async (_req, res) => {
  try { res.json(await validateGarminSession()) }
  catch (err) { res.status(500).json({ error: err.message }) }
})

app.post('/api/garmin/disconnect', (_req, res) => {
  disconnectGarmin()
  // Bust the cache so Garmin rides stop appearing immediately
  activityCache    = null
  activityInFlight = null
  res.json({ success: true })
})

// ─── Whoop OAuth ───────────────────────────────────────────────────────────────

// Step 1 — redirect user to Whoop's authorization page
app.get('/auth/whoop/login', (_req, res) => {
  try {
    res.redirect(getAuthUrl())
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Step 2 — Whoop redirects back here with ?code=...
app.get('/auth/whoop/callback', async (req, res) => {
  const { code, error } = req.query
  debugLog('[Whoop callback] hit — code present:', Boolean(code), 'error:', error || 'none')
  if (error || !code) {
    return res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent(error || 'no_code')}`)
  }
  try {
    await connectWhoop(code)
    debugLog('[Whoop callback] session stored OK —', JSON.stringify(getWhoopStatus()))
    res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop=connected`)
  } catch (err) {
    console.error('/auth/whoop/callback error:', err.message)
    res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent(err.message)}`)
  }
})

// ─── Whoop data ────────────────────────────────────────────────────────────────

app.get('/api/whoop/status', (_req, res) => {
  res.json(getWhoopStatus())
})

app.get('/api/whoop/recovery', async (_req, res) => {
  try {
    const [recovery, sleep] = await Promise.all([getLatestRecovery(), getLatestSleep()])
    res.json({ ...recovery, ...sleep })
  } catch (err) {
    console.error('/api/whoop/recovery error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/whoop/disconnect', (_req, res) => {
  disconnectWhoop()
  res.json({ success: true })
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

// ─── FIT file upload ──────────────────────────────────────────────────────────
// Accepts a raw .fit file binary and returns the parsed activity in the same
// shape as Garmin/Zwift results. Also injects it into the live activity cache
// so the calendar reflects it without waiting for the next full refresh.

app.post('/api/activities/upload',
  express.raw({ type: '*/*', limit: '25mb' }),
  async (req, res) => {
    const ftp = parseInt(req.query.ftp || '260', 10)
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: 'No file received' })
    }
    try {
      const activity = await parseFitBuffer(req.body, ftp, { source: 'upload', idPrefix: 'upload' })
      if (!activity) {
        return res.status(400).json({ error: 'Could not parse FIT file — make sure it is a valid .fit recording' })
      }
      // Inject into the in-memory cache so the calendar shows it immediately
      if (activityCache) {
        const byDate = activityCache.data.byDate
        if (!byDate[activity.date]) byDate[activity.date] = []
        if (!byDate[activity.date].find(a => a.id === activity.id)) {
          byDate[activity.date].push(activity)
          byDate[activity.date].sort((a, b) => b.moving_time_s - a.moving_time_s)
        }
      }
      console.log(`[Upload] ${activity.date} — ${activity.name} (${activity.duration}, ${activity.est_tss} TSS)`)
      res.json({ activity })
    } catch (err) {
      console.error('/api/activities/upload error:', err.message)
      res.status(400).json({ error: err.message || 'Upload failed' })
    }
  }
)

// ─── User workouts (planned calendar items) ────────────────────────────────────
// Persists to data/user-workouts.json so browser clears never lose calendar data.

const USER_WORKOUTS_FILE = path.join(__dirname, '..', 'data', 'user-workouts.json')

function readUserWorkouts() {
  try { return JSON.parse(fs.readFileSync(USER_WORKOUTS_FILE, 'utf8')) } catch { return {} }
}

app.get('/api/user-workouts', (_req, res) => {
  res.json(readUserWorkouts())
})

app.post('/api/user-workouts', (req, res) => {
  try {
    fs.mkdirSync(path.dirname(USER_WORKOUTS_FILE), { recursive: true })
    fs.writeFileSync(USER_WORKOUTS_FILE, JSON.stringify(req.body, null, 2))
    res.json({ ok: true })
  } catch (err) {
    console.error('/api/user-workouts write error:', err.message)
    res.status(500).json({ error: err.message })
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
  if (!process.env.WHOOP_CLIENT_ID) {
    console.warn('  ⚠  WHOOP_CLIENT_ID not set — Whoop OAuth will not work')
    console.warn('     Copy .env.example → .env and fill in your credentials')
  }
})
