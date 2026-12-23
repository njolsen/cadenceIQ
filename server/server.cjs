'use strict'

require('dotenv').config({ quiet: true })

const fs        = require('fs')
const path      = require('path')
const express   = require('express')
const cors      = require('cors')
const { getZwiftActivities, getZwiftStatus }                                        = require('./zwift.cjs')
const { saveUpload, getUploadedActivities }                                        = require('./uploads.cjs')
const { getAuthUrl, connectWhoop, getWhoopStatus, disconnectWhoop,
        getLatestRecovery, getLatestSleep, getWhoopActivities,
        getWhoopDays }                                              = require('./whoop.cjs')
const { getAuthUrl: getStravaAuthUrl, connectStrava, getStravaStatus, disconnectStrava,
        getStravaActivities, getStravaHistory }                                      = require('./strava.cjs')
const { getAuthUrl: getGoogleAuthUrl, connectGoogle, getGoogleStatus, disconnectGoogle,
        getBusyEvents }                                                              = require('./google.cjs')
const { getAuthUrl: getGarminAuthUrl, connectGarmin, getGarminStatus, disconnectGarmin } = require('./garmin.cjs')
const { getAuthUrl: getOuraAuthUrl, connectOura, disconnectOura, ouraRouter } = require('./oura.cjs')
const { getAuthUrl: getWahooAuthUrl, connectWahoo, disconnectWahoo, wahooRouter } = require('./wahoo.cjs')
const { webhookRouter: wahooWebhookRouter } = require('./wahooWebhook.cjs')
const { pushRouter: garminPushRouter }                                              = require('./garminPush.cjs')
const { createState, takeState }                                                    = require('./oauthState.cjs')
const { getAdmin, userFromRequest }                                                 = require('./supabaseAdmin.cjs')
const { accountRouter }                                                             = require('./account.cjs')
const { asRider }                                                                   = require('./riderState.cjs')
const { adminRouter }                                                               = require('./admin.cjs')
const { calendarFeedsRouter }                                                       = require('./calendarFeeds.cjs')
const { signupRouter }                                                              = require('./signup.cjs')
const { getSegments }                                                               = require('./stravaSegments.cjs')
const { sendRide, uploadStatus, sendError, MAX_BYTES: STRAVA_UPLOAD_MAX }           = require('./stravaUpload.cjs')
const { STRAVA_FULL }                                                              = require('./stravaCapacity.cjs')
const { webhookRouter }                                                             = require('./stravaWebhook.cjs')
const { appleHealthRouter, appleRouter }                                            = require('./appleHealth.cjs')
const { coachRouter }                                                               = require('./coach.cjs')
const { storyRouter }                                                               = require('./coachStory.cjs')
const { reviewRouter }                                                              = require('./coachReview.cjs')
const { planAiRouter }                                                              = require('./planAi.cjs')
const { requireFeature }                                                            = require('./tierGate.cjs')
const { rateLimit }                                                                 = require('./rateLimit.cjs')
const { feedRouter }                                                                = require('./feed.cjs')
const { groupRidesRouter }                                                          = require('./groupRides.cjs')
const { unsubscribeRouter } = require('./unsubscribe.cjs')
const { debugLog }                                                                  = require('./utils.cjs')

const app  = express()

// Hosted (Vercel, CIQ-17): every /api request needs a signed-in rider and runs as that rider;
// there is no disk and no Zwift folder. Locally the server reads this computer's files, and
// runs as the rider whose session a request carries, or the single local rider without one.
const HOSTED = Boolean(process.env.VERCEL || process.env.HOSTED)

// CIQ-16 retired the unofficial Garmin login (Garmin rides now come through Strava). Its saved
// session held Garmin tokens, so delete it if an older version left one behind.
const OLD_GARMIN_SESSION = path.join(__dirname, '..', '.garmin-session.json')
if (!HOSTED) try {
  if (fs.existsSync(OLD_GARMIN_SESSION)) {
    fs.unlinkSync(OLD_GARMIN_SESSION)
    console.log('Removed the old Garmin session file (.garmin-session.json)')
  }
} catch (err) {
  console.warn('Could not remove .garmin-session.json; delete it by hand:', err.code)
}
const PORT = 3001
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173'

app.use(cors({ origin: FRONTEND_ORIGIN }))
// Garmin pushes (CIQ-39): public (Garmin has no session) and before the app's body parser,
// since activity details can be larger than its limit. Behind a secret path; see garminPush.cjs.
app.use('/api/garmin/push', garminPushRouter())
app.use(express.json({ limit: '512kb' })) // a plan file's text for /api/plan-ai/read (CIQ-88)

// Strava webhook events (CIQ-97): public too (Strava has no session); each event is checked
// with Strava before anything is deleted. Like Garmin's pushes, it comes from the provider's
// servers in bursts, so it's mounted before the rate limits.
app.use('/api/strava/webhook', webhookRouter())
// Wahoo's webhook (CIQ-149): public too; checked by Wahoo's webhook token, and each workout is
// read back from Wahoo as the rider before it's saved.
app.use('/api/wahoo/webhook', wahooWebhookRouter())

// Rate limits (CIQ-135, server/rateLimit.cjs): every request by address, then stricter rules
// on the public routes below and, after the sign-in check, per rider.
app.use(['/api', '/auth'], rateLimit('ip'))
// Sign up from the landing page (CIQ-95): public, so it comes before the sign-in check below.
app.post('/api/signup', rateLimit('signup'))
app.use('/api/signup', signupRouter({ frontendOrigin: FRONTEND_ORIGIN }))
// Apple Health days from the rider's iPhone Shortcut (CIQ-168): public too (a Shortcut has no
// session); the rider's own key in the Authorization header is the proof.
app.post('/api/apple/health', rateLimit('apple'))
app.use('/api/apple/health', appleHealthRouter())
// One-click unsubscribe from the parts email (CIQ-254): public (a mail app has no session);
// the link's own encrypted token is the proof.
app.use('/api/email/unsubscribe', rateLimit('unsubscribe'), unsubscribeRouter())

// Who is asking: the rider behind "Authorization: Bearer <Supabase session>", as req.userId.
// Hosted, every /api route needs one (BikeReg too, so it isn't an open proxy); the OAuth
// callbacks under /auth are protected by their signed state instead.
app.use('/api', async (req, res, next) => {
  try {
    req.userId = await userFromRequest(req)
  } catch (err) {
    console.error('Session check failed:', err.message)
    return res.status(503).json({ error: "Couldn't check your sign-in. Try again" })
  }
  if (HOSTED && !req.userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
  asRider(req.userId, next) // Whoop / Strava calls below use this rider's tokens
})
app.use('/api', rateLimit('rider'))
// Stricter per-rider rules: AI (on top of the coach's own caps), ride files, anything that
// calls a provider on demand, and BikeReg.
const POST_ONLY = mw => (req, res, next) => (req.method === 'POST' ? mw(req, res, next) : next())
app.use(['/api/coach/ask', '/api/coach/story', '/api/coach/review', '/api/plan-ai/read', '/api/plan-ai/build'], POST_ONLY(rateLimit('ai')))
// What the rider's tier includes (CIQ-158, lib/tiers.js FEATURES): enforced here, before the AI runs.
app.use('/api/coach/ask', POST_ONLY(requireFeature('coachChat')))
// The AI's wording of the day (CIQ-71) left the plans with the old Overview (CIQ-258): no tier
// lists it, so requireFeature refuses it for every rider (allowed only with no database, locally).
app.use('/api/coach/story', POST_ONLY(requireFeature('aiStory')))
app.use('/api/coach/review', POST_ONLY(requireFeature('weeklyReview')))
app.use(['/api/plan-ai/read', '/api/plan-ai/build'], POST_ONLY(requireFeature('aiPlans')))
app.post(['/api/activities/upload', '/api/strava/upload/:externalId', '/api/group-rides/:eventId/times'], rateLimit('upload'))
app.post(['/api/strava/connect', '/api/garmin/connect', '/api/oura/connect', '/api/google/connect', '/api/whoop/connect',
  '/api/oura/sync', '/api/apple/key', '/api/admin/invite', '/api/wahoo/connect', '/api/wahoo/sync'], rateLimit('connect'))
app.get('/api/bikereg/search', rateLimit('bikereg'))
app.use('/api/feed', POST_ONLY(rateLimit('social'))) // kudos and comments (CIQ-125)

// The owner's Testers card (CIQ-28): invite, list, remove / restore testers.
app.use('/api/admin', adminRouter({ frontendOrigin: FRONTEND_ORIGIN }))
app.use('/api/feed', feedRouter()) // the Social feed of rides (CIQ-125)
app.use('/api/group-rides', groupRidesRouter()) // time a rider on a group ride's segments (CIQ-252)
app.use('/api/calendars', calendarFeedsRouter()) // calendars added by ICS link (CIQ-81)
app.use('/api/apple', appleRouter()) // the rider's Apple Health key: status, make one, disconnect (CIQ-168)

// The AI coach (CIQ-70): off unless ANTHROPIC_API_KEY is set and the owner switched it on.
app.use('/api/coach/story', storyRouter()) // the Overview's wording (CIQ-71)
app.use('/api/coach/review', reviewRouter()) // the weekly review (CIQ-74)
app.use('/api/coach', coachRouter())
// AI for training plans (CIQ-88 read a plan file, CIQ-93 build one from the answers): behind the coach's switch.
app.use('/api/plan-ai', planAiRouter())

// Delete my account (CIQ-35): disconnect apps, delete files, delete the account (rows cascade).
app.use('/api/account', accountRouter({ disconnects: [disconnectStrava, disconnectGoogle, disconnectWhoop, disconnectGarmin, disconnectOura, disconnectWahoo] }))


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

// ─── Activities (Zwift + Whoop + uploads + Strava) ──────────────────────────────────────
// Parsing 500+ FIT files is slow on a cold start. We deduplicate concurrent
// requests so only one parse runs at a time, and cache the result for 5 min.

const ACTIVITY_CACHE_TTL = 30 * 60 * 1000
let activityCache = null   // { key, data, ts } — key is rider + range + FTP, since TSS depends on FTP
const activityInFlight = new Map()  // key → shared Promise while a parse is running

// Every source's activities for a date range, unmerged. A failing Whoop or Strava leaves the
// other sources showing. Strava is optional: the app imports it on its own (CIQ-12). The
// hosted server has no Zwift folder or uploads (Zwift rides come through Garmin Connect or uploads there, CIQ-128).
const NO_FILES = { activities: [] }
async function fetchSources(start, end, ftp, { strava = true } = {}) {
  const soft = name => err => {
    console.error(`/api/activities ${name} error:`, err.message)
    return { activities: [], connected: true, error: err.message }
  }
  const [zwift, whoop, uploads, stravaResult] = await Promise.all([
    HOSTED ? NO_FILES : getZwiftActivities(start, end, ftp),
    getWhoopActivities(start ?? '2020-01-01', end ?? new Date().toISOString().substring(0, 10)).catch(soft('whoop')),
    HOSTED ? NO_FILES : getUploadedActivities(start, end, ftp),
    strava ? getStravaActivities(start, end, ftp).catch(soft('strava')) : { activities: [], connected: false },
  ])
  return { zwift, whoop, uploads, strava: stravaResult }
}

// How the app asks rides to be scored: ?ftp= (watts) and ?hr= (threshold heart rate, bpm,
// CIQ-243), each dropped when it isn't a believable number.
function scoringFrom(query) {
  const num = (v, lo, hi) => { const n = parseInt(v, 10); return n >= lo && n <= hi ? n : null }
  return { ftp: num(query.ftp, 1, 2000), thresholdHr: num(query.hr, 100, 230) }
}

async function buildActivities(start, end, ftp) {
  const r = await fetchSources(start, end, ftp)
  const all = [...r.zwift.activities, ...r.whoop.activities, ...r.uploads.activities, ...r.strava.activities]
  const { mergeActivities } = await import('../src/lib/mergeActivities.js')
  const merged = mergeActivities(all)  // one ride recorded by several sources counts once
  return {
    byDate: indexByDate(merged),
    meta: {
      merged: all.length - merged.length,
      zwift:  { count: r.zwift.activities.length, dir: r.zwift.dir, error: r.zwift.error },
      whoop:  { connected: r.whoop.connected,  count: r.whoop.activities.length, error: r.whoop.error },
      uploads: { count: r.uploads.activities.length },
      strava: { connected: r.strava.connected, count: r.strava.activities.length, error: r.strava.error },
      ftp: ftp?.ftp ?? null,
    },
  }
}

app.get('/api/activities', async (req, res) => {
  const { start, end } = req.query
  const ftp = scoringFrom(req.query)  // no FTP → heart rate or duration estimates

  const key = `${req.userId}|${start}|${end}|${JSON.stringify(ftp)}`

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

// The sources only this computer can read (Zwift files, Whoop workouts, uploaded
// .fit files), unmerged, for the app to save to the activities table (CIQ-66). Each has
// `source` and `external_id` (its id in that source). Strava is saved by its own import.
app.get('/api/activities/local', async (req, res) => {
  const { start, end } = req.query
  const ftp = scoringFrom(req.query)
  try {
    const r = await fetchSources(start, end, ftp, { strava: false })
    const activities = [...r.zwift.activities, ...r.whoop.activities, ...r.uploads.activities]
      .map(a => ({ ...a, external_id: String(a.id).slice(a.source.length + 1) })) // 'zwift_<file>' → '<file>'
    res.json({ activities })
  } catch (err) {
    console.error('/api/activities/local error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// A .fit file sent as the raw request body (or, since CIQ-148, a .gpx / .tcx, either gzipped), scored with the shared formula; tz = the rider's timezone for files without local time. Locally it's
// kept in data/uploads/ and the activity cache is cleared so the next load includes it;
// hosted it's only read (Vercel takes request bodies up to about 4.5 MB).
app.post('/api/activities/upload', express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
  const ftp = scoringFrom(req.query)
  const timezone = typeof req.query.tz === 'string' && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(req.query.tz) ? req.query.tz : null
  try {
    const result = await saveUpload(req.body, ftp, { keep: !HOSTED, timezone })
    if (!result.duplicate) activityCache = null
    res.json(result)
  } catch (err) {
    res.status(400).json({ error: err.message, ...(err.code === 'no_ride' ? { code: 'no_ride' } : {}) })
  }
})

app.get('/api/zwift/status', (_req, res) => {
  res.json(HOSTED ? { found: false, count: 0, hosted: true } : getZwiftStatus())
})

// ─── Strava ────────────────────────────────────────────────────────────────────

// The app asks for the login link with the rider's Supabase session (Authorization: Bearer),
// so the tokens can be saved for that rider. Required when tokens go to the database.
// The state's nonce goes in a cookie only this browser sends back to the callback.
const nonceCookie = provider => `ciq_oauth_${provider}`

function startOAuth(provider, authUrlFor, req, res) {
  try {
    if (getAdmin() && !req.userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
    const { state, nonce } = createState(provider, req.userId)
    const url = authUrlFor(state, nonce) // Garmin derives its PKCE challenge from the nonce
    res.cookie(nonceCookie(provider), nonce, {
      httpOnly: true, sameSite: 'lax', secure: HOSTED, maxAge: 10 * 60 * 1000, path: `/auth/${provider}`,
    })
    res.json({ url })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
}

// → { userId } when the callback's state is ours and this browser started the login.
function finishOAuth(provider, req, res) {
  const nonce = (req.get('cookie') || '').split(';').map(c => c.trim().split('='))
    .find(([k]) => k === nonceCookie(provider))?.[1]
  res.clearCookie(nonceCookie(provider), { path: `/auth/${provider}` })
  return takeState(provider, req.query.state, nonce)
}

// Refused while Strava's athlete limit is reached (CIQ-140): Strava would only show its own error page.
app.post('/api/strava/connect', async (req, res) => {
  try {
    const st = await getStravaStatus()
    if (!st.connected && st.full) return res.status(409).json({ error: STRAVA_FULL, full: true })
  } catch (err) {
    debugLog('[Strava] capacity not checked:', err.message)
  }
  startOAuth('strava', getStravaAuthUrl, req, res)
})

// Strava redirects back with ?code, ?state and the granted ?scope (or ?error=access_denied).
app.get('/auth/strava/callback', async (req, res) => {
  const { code, scope, error } = req.query
  debugLog('[Strava callback] code received:', Boolean(code), 'error:', error || 'none')
  if (error || !code) {
    return res.redirect(`${FRONTEND_ORIGIN}/athlete?strava_error=${encodeURIComponent(error === 'access_denied' ? 'Strava access was declined' : 'Strava login failed')}`)
  }
  const started = finishOAuth('strava', req, res)
  if (!started) return res.redirect(`${FRONTEND_ORIGIN}/athlete?strava_error=${encodeURIComponent('Strava login expired or was not started here. Try again')}`)
  try {
    await asRider(started.userId, () => connectStrava(code, scope))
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
  const ftp = scoringFrom(req.query)
  try {
    res.json({ activities: await getStravaHistory(since, ftp) })
  } catch (err) {
    console.error('/api/strava/history error:', err.message)
    res.status(502).json({ error: err.message })
  }
})

// A ride done in CadenceIQ goes to the rider's Strava (CIQ-208): the FIT file as the body; then
// GET with ?upload= until Strava has made the activity. See server/stravaUpload.cjs.
app.post('/api/strava/upload/:externalId', express.raw({ type: '*/*', limit: STRAVA_UPLOAD_MAX }), async (req, res) => {
  try {
    res.json(await sendRide(req.params.externalId, Buffer.isBuffer(req.body) ? req.body : null))
  } catch (err) {
    sendError(res, err)
  }
})

app.get('/api/strava/upload/:externalId', async (req, res) => {
  try {
    res.json(await uploadStatus(req.params.externalId, req.query.upload))
  } catch (err) {
    sendError(res, err)
  }
})

// A Strava ride's notable segment efforts (CIQ-117), fetched once when its detail is opened.
app.get('/api/strava/segments/:id', async (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.id)) return res.status(400).json({ error: 'Strava activity id required' })
  try {
    res.json(await getSegments(req.params.id))
  } catch (err) {
    if (err.status === 404 || err.status === 409) return res.status(err.status).json({ error: err.message })
    console.error('/api/strava/segments error:', err.message)
    res.status(502).json({ error: err.message })
  }
})

// ─── Garmin Connect (official API, CIQ-39) ─────────────────────────────────────

app.post('/api/garmin/connect', (req, res) => startOAuth('garmin', getGarminAuthUrl, req, res))

// Garmin redirects back with ?code and ?state (or ?error). The PKCE verifier comes from the
// login's nonce cookie, so only the browser that started the login can finish it.
app.get('/auth/garmin/callback', async (req, res) => {
  const { code, error } = req.query
  debugLog('[Garmin callback] code received:', Boolean(code), 'error:', error || 'none')
  const fail = msg => res.redirect(`${FRONTEND_ORIGIN}/athlete?garmin_error=${encodeURIComponent(msg)}`)
  if (error || !code) return fail(error === 'access_denied' ? 'Garmin Connect access was declined' : 'Garmin Connect login failed')
  const started = finishOAuth('garmin', req, res)
  if (!started) return fail('Garmin Connect login expired or was not started here. Try again')
  try {
    await asRider(started.userId, () => connectGarmin(code, started.nonce))
    res.redirect(`${FRONTEND_ORIGIN}/athlete?garmin=connected`)
  } catch (err) {
    console.error('/auth/garmin/callback error:', err.message)
    fail(err.message)
  }
})

app.get('/api/garmin/status', async (req, res) => {
  try {
    const st = await getGarminStatus()
    // The watch's newest health day (CIQ-177), for the wearable row's line.
    const db = st.connected && st.health && req.userId ? getAdmin() : null
    if (db) {
      const { data } = await db.from('recovery_days').select('date')
        .eq('user_id', req.userId).eq('source', 'garmin').order('date', { ascending: false }).limit(1).maybeSingle()
      st.lastDay = data?.date ?? null
    }
    res.json(st)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Deletes the registration at Garmin, then the rides saved from Garmin, then the tokens.
app.post('/api/garmin/disconnect', async (_req, res) => {
  try {
    await disconnectGarmin()
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ─── Oura Ring (CIQ-170) ───────────────────────────────────────────────────────

app.post('/api/oura/connect', (req, res) => startOAuth('oura', getOuraAuthUrl, req, res))

// Oura redirects back with ?code and ?state (or ?error).
app.get('/auth/oura/callback', async (req, res) => {
  const { code, error } = req.query
  debugLog('[Oura callback] code received:', Boolean(code), 'error:', error || 'none')
  const fail = msg => res.redirect(`${FRONTEND_ORIGIN}/athlete?oura_error=${encodeURIComponent(msg)}`)
  if (error || !code) return fail(error === 'access_denied' ? 'Oura access was declined' : 'Oura login failed')
  const started = finishOAuth('oura', req, res)
  if (!started) return fail('Oura login expired or was not started here. Try again')
  try {
    await asRider(started.userId, () => connectOura(code))
    res.redirect(`${FRONTEND_ORIGIN}/athlete?oura=connected`)
  } catch (err) {
    console.error('/auth/oura/callback error:', err.message)
    fail(err.message)
  }
})

// status, sync (saves new days to recovery_days), disconnect
app.use('/api/oura', ouraRouter())

// ─── Wahoo (CIQ-149) ───────────────────────────────────────────────────────────

app.post('/api/wahoo/connect', (req, res) => startOAuth('wahoo', getWahooAuthUrl, req, res))

// Wahoo redirects back with ?code and ?state (or ?error).
app.get('/auth/wahoo/callback', async (req, res) => {
  const { code, error } = req.query
  debugLog('[Wahoo callback] code received:', Boolean(code), 'error:', error || 'none')
  const fail = msg => res.redirect(`${FRONTEND_ORIGIN}/athlete?wahoo_error=${encodeURIComponent(msg)}`)
  if (error || !code) return fail(error === 'access_denied' ? 'Wahoo access was declined' : 'Wahoo login failed')
  const started = finishOAuth('wahoo', req, res)
  if (!started) return fail('Wahoo login expired or was not started here. Try again')
  try {
    await asRider(started.userId, () => connectWahoo(code))
    res.redirect(`${FRONTEND_ORIGIN}/athlete?wahoo=connected`)
  } catch (err) {
    console.error('/auth/wahoo/callback error:', err.message)
    fail(err.message)
  }
})

// status, sync (saves new rides to activities), disconnect (revokes at Wahoo, deletes its rides)
app.use('/api/wahoo', wahooRouter())

// ─── Google Calendar (read-only, CIQ-20) ───────────────────────────────────────

app.post('/api/google/connect', (req, res) => startOAuth('google', getGoogleAuthUrl, req, res))

// Google redirects back with ?code and ?state (or ?error=access_denied).
app.get('/auth/google/callback', async (req, res) => {
  const { code, error } = req.query
  debugLog('[Google callback] code received:', Boolean(code), 'error:', error || 'none')
  const fail = msg => res.redirect(`${FRONTEND_ORIGIN}/athlete?google_error=${encodeURIComponent(msg)}`)
  if (error || !code) return fail(error === 'access_denied' ? 'Google Calendar access was declined' : 'Google login failed')
  const started = finishOAuth('google', req, res)
  if (!started) return fail('Google login expired or was not started here. Try again')
  try {
    await asRider(started.userId, () => connectGoogle(code))
    res.redirect(`${FRONTEND_ORIGIN}/athlete?google=connected`)
  } catch (err) {
    console.error('/auth/google/callback error:', err.message)
    fail(err.message)
  }
})

app.get('/api/google/status', async (_req, res) => {
  try {
    res.json(await getGoogleStatus())
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/google/disconnect', async (_req, res) => {
  try {
    await disconnectGoogle()
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Busy events between ?timeMin and ?timeMax (ISO instants: the browser sends its own local
// day, since only it knows the rider's time zone). → { events: [{ id, title, start, end }] }
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/
app.get('/api/google/events', async (req, res) => {
  const { timeMin, timeMax } = req.query
  if (!ISO_INSTANT.test(timeMin || '') || !ISO_INSTANT.test(timeMax || '')) return res.status(400).json({ error: 'timeMin and timeMax (ISO times) required' })
  try {
    res.json({ events: await getBusyEvents(timeMin, timeMax) })
  } catch (err) {
    console.error('/api/google/events error:', err.message)
    res.status(502).json({ error: err.message })
  }
})

// ─── Whoop OAuth ───────────────────────────────────────────────────────────────

app.post('/api/whoop/connect', (req, res) => startOAuth('whoop', getAuthUrl, req, res))

// Whoop redirects back here with ?code and ?state (or ?error).
app.get('/auth/whoop/callback', async (req, res) => {
  const { code, error } = req.query
  debugLog('[Whoop callback] code received:', Boolean(code), 'error:', error || 'none')
  if (error || !code) {
    return res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent(error === 'access_denied' ? 'Whoop access was declined' : 'Whoop login failed')}`)
  }
  const started = finishOAuth('whoop', req, res)
  if (!started) return res.redirect(`${FRONTEND_ORIGIN}/athlete?whoop_error=${encodeURIComponent('Whoop login expired or was not started here. Try again')}`)
  try {
    await asRider(started.userId, () => connectWhoop(code))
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

// ─── Legacy workouts file (one-time import, CIQ-9) ─────────────────────────────
// The old local Mac version saved calendar items to data/user-workouts.json. The app reads
// it once, saves the items to the database, then marks it imported (renamed, never deleted).
// Its contents are personal data: never log them.

const LEGACY_WORKOUTS_FILE   = path.join(__dirname, '..', 'data', 'user-workouts.json')
const LEGACY_WORKOUTS_DONE   = path.join(__dirname, '..', 'data', 'user-workouts.imported.json')

app.get('/api/legacy/user-workouts', (_req, res) => {
  if (HOSTED || !fs.existsSync(LEGACY_WORKOUTS_FILE)) return res.json({})
  try {
    res.json(JSON.parse(fs.readFileSync(LEGACY_WORKOUTS_FILE, 'utf8')))
  } catch {
    res.status(500).json({ error: 'data/user-workouts.json is not valid JSON' })
  }
})

app.post('/api/legacy/user-workouts/imported', (_req, res) => {
  try {
    if (!HOSTED && fs.existsSync(LEGACY_WORKOUTS_FILE)) fs.renameSync(LEGACY_WORKOUTS_FILE, LEGACY_WORKOUTS_DONE)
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

module.exports = app // Vercel runs the app as a function (api/index.js)

if (require.main === module) app.listen(PORT, () => {
  console.log(`CadenceIQ API  →  http://localhost:${PORT}`)
  console.log(getAdmin()
    ? '  Whoop / Strava / Google tokens: database (integration_tokens), shared with the nightly sync'
    : '  Whoop / Strava / Google tokens: local session files (set SUPABASE_URL + SUPABASE_SECRET_KEY for the nightly sync)')
  if (getAdmin()) console.log(process.env.TOKEN_ENCRYPTION_KEY
    ? '  Tokens are encrypted in the database (TOKEN_ENCRYPTION_KEY)'
    : '  Tokens are saved unencrypted: set TOKEN_ENCRYPTION_KEY to encrypt them (docs/deploy.md)')
  if (!process.env.WHOOP_CLIENT_ID) {
    console.warn('  ⚠  WHOOP_CLIENT_ID not set — Whoop OAuth will not work')
    console.warn('     Copy .env.example → .env and fill in your credentials')
  }
})
