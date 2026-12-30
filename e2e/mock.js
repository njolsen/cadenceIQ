// CIQ-133: a fake Supabase and API for the browser smoke tests. The app runs against
// http://fake.supabase.test (playwright.config.js); every request to it and to /api is answered
// here, so the tests need no keys and no network. Data is made up: no real rider's.
import { encodeRoute } from '../src/lib/route.js'
import { readFileSync } from 'node:fs'

export const SUPABASE = 'http://fake.supabase.test'
export const ME = '11111111-1111-4111-8111-111111111111'

// The consent screen shows until the profile has agreed to the current policy, so read it
// from the source (legalText.js reads import.meta.env, so it can't be imported in Node).
const legal = readFileSync(new URL('../src/sections/legal/legalText.js', import.meta.url), 'utf8')
export const POLICY_VERSION = legal.match(/POLICY_VERSION = '([^']+)'/)[1]

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(7, 0, 0, 0); return d }

// Six weeks of rides, so the Overview has a load history and Analytics draws its charts.
const rides = Array.from({ length: 42 }, (_, i) => i + 1).filter(n => n % 7 !== 0).map(n => ({
  id: `a${n}`, user_id: ME, source: 'zwift', external_id: `z${n}`, name: n % 3 ? 'Endurance' : 'Threshold 3x10',
  sport: 'cycling', sport_type: 'virtual_ride', trainer: true,
  date: iso(daysAgo(n)), start_time: daysAgo(n).toISOString(),
  moving_time_s: 3600 + (n % 3) * 900, elapsed_time_s: 3700 + (n % 3) * 900, distance_m: 32000, elevation_gain_m: 250,
  avg_power: 190, normalized_power: n % 3 ? 200 : 245, avg_hr: 140, max_hr: 170,
  // Best efforts on the threshold days, as rides read from .fit files have (CIQ-146 / CIQ-201).
  ...(n % 3 ? {} : { best_efforts: { 5: 820 - n, 60: 420, 300: 330, 480: 310, 1200: 285, 3600: 240 } }),
}))

// The map's style, blank, so no test reaches the real tiles.
export const mockTiles = route => route.fulfill({ json: { version: 8, sources: {}, layers: [] } })

// The same rides, for a test that adds one of its own (CIQ-255).
export const mockRides = rides

const DB = {
  profiles: {
    id: ME, first_name: 'Test', last_name: 'Rider', location: null, ftp: 260, weight_kg: 70, units: 'metric', threshold_hr: 170, max_hr: null,
    timezone: 'America/Denver', setup_done_at: '2026-12-01T00:00:00Z', race_categories: {}, usac_license: null,
    onboarding: { appsSeenAt: 'x', planSeenAt: 'x', tourSeenAt: 'x', hiddenAt: 'x', skipped: [] },
    consent_version: POLICY_VERSION, consent_at: '2026-12-01T00:00:00Z',
  },
  activities: rides,
}

const FRIEND = '22222222-2222-4222-8222-222222222222'

export async function mockSupabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const path = url.pathname
  const one = (req.headers().accept ?? '').includes('pgrst.object')
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  if (path.startsWith('/auth/v1/user')) return json({ id: ME, email: 'rider@test.invalid', aud: 'authenticated', role: 'authenticated', user_metadata: { password_set: true } })
  if (path.startsWith('/auth/')) return json({})
  if (path.startsWith('/storage/')) return json(path.includes('/list') ? [] : {})
  if (path === '/rest/v1/rpc/follows_list') {
    return json([{ user_id: FRIEND, first_name: 'Alex', last_initial: 'R', avatar_url: null, following: null, follower: 'pending', blocked: false, since: '2026-12-01T00:00:00Z' }])
  }
  if (path === '/rest/v1/rpc/event_riders') return json([])
  if (path === '/rest/v1/rpc/my_events' || path === '/rest/v1/rpc/events_near') return json([])
  if (path === '/rest/v1/rpc/friend_code') return json('3f9a0c21b7d4')
  if (path === '/rest/v1/rpc/friend_preview') return json(!req.postDataJSON()?.invite ? [] : [{ first_name: 'Sam', last_initial: 'K', avatar_url: null, is_me: false }])
  if (path === '/rest/v1/rpc/follow_rider') return json('sent')
  if (path === '/rest/v1/rpc/scoreboard_riders') return json([])
  if (path === '/rest/v1/rpc/beta_riders') return json([])
  if (path.startsWith('/rest/v1/rpc/')) return json(null)
  if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/0' } })

  const table = path.replace('/rest/v1/', '')
  if (req.method() !== 'GET') {
    let body = null
    try { body = JSON.parse(req.postData() || 'null') } catch {}
    if (one) return json(Array.isArray(body) ? body[0] ?? {} : body ?? {})
    return json(Array.isArray(body) ? body : body ? [body] : [])
  }
  const data = DB[table]
  if (table === 'profiles') return json(one ? data : [data])
  if (one) return json(Array.isArray(data) ? data[0] ?? null : data ?? null, data ? 200 : 406)
  return json(data ?? [])
}

// A friend's shared ride in the feed (CIQ-125): an outdoor ride with its route's ends cut off.
export const feedRide = {
  id: '33333333-3333-4333-8333-333333333333', userId: '22222222-2222-4222-8222-222222222222', firstName: 'Alex', lastInitial: 'R',
  avatarUrl: null, mine: false, hidden: false, groups: [], friend: true, at: new Date(Date.now() - 3600e3).toISOString(),
  source: 'upload', title: 'Canyon loop', indoor: false, movingS: 5400, distanceM: 42000, climbM: 610, avgPower: null,
  tss: null, avgHr: null, shape: [], route: ['_p~iF~ps|U_ulLnnqC_mqNvxq`@'], kudos: 2, kudoed: false, comments: 1,
}

const along = i => [39 + i * 0.002 + 0.02 * Math.sin(i / 9), -121 - i * 0.003]

// That ride opened (CIQ-248): the friend shares power but not heart rate.
export const feedRideDetail = {
  ride: { ...feedRide, avgPower: 204, route: [encodeRoute(Array.from({ length: 100 }, (_, i) => along(i)))] },
  series: {
    v: 1, t: Array.from({ length: 100 }, (_, i) => i * 54), dist: Array.from({ length: 100 }, (_, i) => i * 420),
    alt: Array.from({ length: 100 }, (_, i) => 1600 + Math.round(200 * Math.sin(i / 16))),
    speed: Array.from({ length: 100 }, (_, i) => 8 + 2 * Math.sin(i / 7)),
    power: Array.from({ length: 100 }, (_, i) => Math.round(200 + 60 * Math.sin(i / 5))),
    lat: Array.from({ length: 100 }, (_, i) => along(i)[0]), lon: Array.from({ length: 100 }, (_, i) => along(i)[1]),
  },
  np: 221, efforts: { 5: 640, 60: 380, 300: 290, 1200: 245 }, shared: null,
}

// The API: sources not connected, the coach off, sign-up closed (waitlist). Anything else
// answers 503, which the app shows as its "couldn't load" states.
export async function mockApi(route) {
  const path = new URL(route.request().url()).pathname
  const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path === '/api/signup') return json({ open: false, reason: 'waitlist' })
  if (path === '/api/feed') return json({ rides: [feedRide], more: false })
  if (path === '/api/feed/preview') return json({ full: null, shared: [] })
  if (path === `/api/feed/${feedRide.id}`) return json(feedRideDetail)
  if (path.startsWith(`/api/feed/${feedRide.id}/`)) {
    if (path.endsWith('/comments') && route.request().method() === 'GET') {
      return json({ comments: [{ id: 'c1', firstName: 'Alex', lastInitial: 'R', avatarUrl: null, body: 'Big day out', at: new Date().toISOString(), canDelete: false }] })
    }
    return json({ ok: true })
  }
  if (path === '/api/zwift/status') return json({ hosted: true })
  if (path === '/api/coach/status') return json(coachStatus())
  if (/^\/api\/[a-z]+\/status$/.test(path)) return json({ connected: false, configured: false, enabled: false })
  return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"not in the smoke test"}' })
}

// The coach's status (CIQ-160): off, with a Base rider's allowances. on / reason / used change it
// for a browser check of the meters and the limit.
export function coachStatus({ on = false, reason = 'off', tier = 'base', used = 0, plansUsed = 0 } = {}) {
  const limits = { free: [3, 0], base: [100, 2], peak: [150, null] }[tier]
  const left = (limit, u) => (limit === null ? null : Math.max(0, limit - u))
  return {
    on, reason, message: on ? null : reason === 'allowance' ? `You've used your ${limits[0]} questions this month. They come back on January 1` : 'Coach is off', tier,
    allowance: { feature: 'coachChat', per: 'questions a month', limit: limits[0], used, left: left(limits[0], used), since: '2026-12-01T00:00:00.000Z', resets: '2027-01-01T00:00:00.000Z' },
    plans: { feature: 'aiPlans', per: 'plans a season', limit: limits[1], used: limits[1] === null ? null : plansUsed, left: left(limits[1], plansUsed), since: null, resets: null },
  }
}

// A signed-in session in the place supabase-js keeps it (sb-<host's first label>-auth-token).
export function sessionScript(me) {
  localStorage.setItem('sb-fake-auth-token', JSON.stringify({
    access_token: 'e2e.token.x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    user: { id: me, email: 'rider@test.invalid', aud: 'authenticated', role: 'authenticated', user_metadata: { password_set: true } },
  }))
}

// A plan for the signed-in rider (CIQ-158): their entitlements rows, as `grantRoute(tier)` for
// page.route(`${SUPABASE}/rest/v1/entitlements**`, …). 'free' = no grant.
export function grantRoute(tier) {
  const rows = tier === 'free' ? [] : [{ tier, source: 'owner', starts_at: '2026-01-01T00:00:00Z', ends_at: null }]
  return route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
}
