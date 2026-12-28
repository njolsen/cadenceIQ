// The landing page's pictures: screenshots of the app itself, with a made-up rider's data (never a
// real one), written to public/landing/*.webp. Rerun after a screen they show changes:
//   node scripts/landing_shots.mjs
// Starts its own dev server against a fake Supabase (e2e/mock.js answers it), at a fixed date.
import { writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mockSupabase, mockApi, mockTiles, sessionScript, grantRoute, SUPABASE, ME, POLICY_VERSION } from '../e2e/mock.js'

const PORT = 4188
const OUT = 'public/landing'
const NOW = new Date('2027-05-13T08:30:00') // a Thursday in the build block
Object.assign(process.env, { TZ: 'America/Denver', VITE_SUPABASE_URL: SUPABASE, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake', VITE_TURNSTILE_SITE_KEY: '' })

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const day = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); d.setHours(7, 0, 0, 0); return d }

function demoData(lib) {
  // Twelve weeks of rides to yesterday: rest Monday and Friday, a long Saturday.
  const rides = []
  for (let n = -84; n < 0; n++) {
    const dow = day(n).getDay()
    if (dow === 1 || dow === 5) continue
    const [name, secs, np] = dow === 2 ? ['Sweet spot', 5400, 215] : dow === 4 ? ['Threshold', 4500, 222]
      : dow === 6 ? ['Long ride', 10800, 176] : dow === 0 ? ['Tempo', 6300, 190] : ['Easy spin', 3600, 150]
    // This week's Sweet spot ride as long as the plan asked, so it reads To plan.
    const build = n === -2 ? 4560 / secs : 1 + (n + 84) / 700
    rides.push({
      id: `r${n}`, user_id: ME, source: 'garmin', external_id: `r${n}`, name, sport: 'cycling', sport_type: 'road_biking',
      trainer: false, date: iso(day(n)), start_time: day(n).toISOString(), moving_time_s: Math.round(secs * build),
      elapsed_time_s: Math.round(secs * build) + 200, distance_m: Math.round(secs * 8), elevation_gain_m: 300,
      avg_power: np - 12, normalized_power: np, avg_hr: 138, max_hr: 168,
    })
  }
  // This week's sessions, built from the app's own workout library.
  const item = (s, extra = {}) => ({ type: 'bike', name: s.title, totalMin: s.minutes, tss: s.tss, blocks: lib.blocks(s.structure), ...extra })
  const plan = [
    [-2, item(lib.intervalSession('sweetSpot', 1, 100))], [-1, item(lib.steady.endurance(60))],
    [0, item(lib.intervalSession('threshold', 1, 100))], [2, item(lib.steady.endurance(180))], [3, item(lib.intervalSession('tempo', 1, 100))],
  ]
  const workouts = plan.map(([n, { type, name, ...structure }], i) => ({
    id: `w${i}`, user_id: ME, date: iso(day(n)), kind: type, name, structure, plan_id: null, key_session: false,
  }))
  // Six weeks of Whoop mornings; today's is well under the usual, so the app offers a swap.
  const usual = [66, 71, 58, 64, 69, 62, 55]
  const recovery = Array.from({ length: 43 }, (_, i) => i - 42).map(n => ({
    date: iso(day(n)), source: 'whoop', recovery_score: n === 0 ? 41 : usual[(n + 49) % 7], hrv_ms: n === 0 ? 48 : 60 + ((n + 49) % 5) * 2,
    resting_hr: n === 0 ? 53 : 48 + ((n + 49) % 3), sleep_hours: n === 0 ? 5.9 : 7.1 + ((n + 49) % 4) * 0.2,
    sleep_efficiency: 90, sleep_performance: 82, strain: 11, calories: 2600, wake_time: null,
  }))
  const race = (id, date, name, priority) => ({ id, name, date, priority, event_type: 'Road Race', distance: null, location: null, goal: null, url: null, registered: true, source: 'manual', external_id: null })
  const limit = km => km * 1000
  const part = (id, name, pct, km) => ({ id, bike_id: 'b1', name, installed_on: iso(NOW), installed_with_bike: false, base_distance_m: limit(km) * pct, limit_m: limit(km), note: null })
  return {
    profiles: {
      id: ME, first_name: 'Jordan', last_name: 'Lee', location: null, ftp: 255, weight_kg: 72, units: 'imperial', threshold_hr: 168, max_hr: null,
      timezone: 'America/Denver', setup_done_at: '2027-01-01T00:00:00Z', race_categories: {}, usac_license: null,
      onboarding: { appsSeenAt: 'x', planSeenAt: 'x', tourSeenAt: 'x', hiddenAt: 'x', skipped: [] },
      consent_version: POLICY_VERSION, consent_at: '2027-01-01T00:00:00Z',
    },
    activities: rides,
    workouts,
    recovery_days: recovery,
    seasons: [{ id: 's1', start_date: '2027-01-04', end_date: '2027-09-26', plan: { weeklyTss: 360 } }],
    races: [race('c1', '2027-04-10', 'Spring Road Race', 'B'), race('c2', '2027-06-19', 'Front Range Classic', 'A'), race('c3', '2027-08-21', 'Hill Climb Champs', 'B')],
    bikes: [{ id: 'b1', name: 'Race bike', category: 'Road', purchased_on: '2025-03-01', base_distance_m: 9200000, groupset: null, wheelset: null, retired_on: null, strava_gear_id: null, photo_path: null, default_outdoor: true, default_indoor: false }],
    components: [part('p1', 'Chain', 0.82, 4000), part('p2', 'Rear tyre', 1.04, 4500), part('p3', 'Cassette', 0.34, 12000), part('p4', 'Brake pads (rear)', 0.55, 5000)],
  }
}

// Supabase with the demo tables (date and eq filters honoured), everything else as the tests' mock.
const demoSupabase = DB => async route => {
  const url = new URL(route.request().url())
  const table = url.pathname.replace('/rest/v1/', '')
  if (route.request().method() !== 'GET' || !(table in DB)) return mockSupabase(route)
  const one = (route.request().headers().accept ?? '').includes('pgrst.object')
  let rows = [DB[table]].flat()
  for (const [col, f] of url.searchParams) {
    const [op, ...rest] = f.split('.'), v = rest.join('.')
    if (!['date', 'id'].includes(col)) continue
    if (op === 'eq') rows = rows.filter(r => r[col] === v)
    if (op === 'gte') rows = rows.filter(r => r[col] >= v)
    if (op === 'lte') rows = rows.filter(r => r[col] <= v)
    if (op === 'lt') rows = rows.filter(r => r[col] < v)
  }
  return route.fulfill({ json: one ? rows[0] ?? null : rows })
}

const demoApi = DB => route => {
  const path = new URL(route.request().url()).pathname
  const today = DB.recovery_days.at(-1)
  if (path === '/api/whoop/status') return route.fulfill({ json: { connected: true, configured: true, name: 'Jordan' } })
  if (path === '/api/whoop/recovery') return route.fulfill({ json: { recovery: today.recovery_score, hrv: today.hrv_ms, rhr: today.resting_hr, sleep: today.sleep_hours, sleepPerformance: 82, strain: 11, hrvTrend: 'down', rhrTrend: 'up', sleepTrend: 'down' } })
  if (path === '/api/whoop/days' || path === '/api/activities/local') return route.fulfill({ json: [] })
  return mockApi(route)
}

const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const { intervalSession, steady } = await server.ssrLoadModule('/src/sections/athlete/calendar/build/workoutLibrary.js')
const { parseStructure } = await server.ssrLoadModule('/src/sections/athlete/calendar/upload/planRead.js')
const DB = demoData({ intervalSession, steady, blocks: s => parseStructure(s).blocks })
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {})
mkdirSync(OUT, { recursive: true })

async function open(path, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, timezoneId: 'America/Denver', baseURL: `http://localhost:${PORT}` })
  const page = await context.newPage()
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(sessionScript, ME)
  await page.route(`${SUPABASE}/**`, demoSupabase(DB))
  await page.route(`${SUPABASE}/rest/v1/entitlements**`, grantRoute('base'))
  await page.route('**/api/**', demoApi(DB))
  await page.route('**/tiles.openfreemap.org/**', mockTiles)
  page.on('pageerror', e => console.log('page error:', e.message))
  await page.goto(path)
  await page.addStyleTag({ content: '[data-feedback-ui]{display:none!important} *{caret-color:transparent!important}' })
  return { page, context }
}

// PNG → WebP in the browser, to keep the landing page light.
async function save(page, png, name) {
  const data = await page.evaluate(async b64 => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    c.getContext('2d').drawImage(img, 0, 0)
    return { url: c.toDataURL('image/webp', 0.86), w: img.width, h: img.height }
  }, png.toString('base64'))
  writeFileSync(`${OUT}/${name}.webp`, Buffer.from(data.url.split(',')[1], 'base64'))
  console.log(name, data.w, data.h)
}

const settle = page => page.waitForTimeout(2500)

{ // Today on a phone
  const { page, context } = await open('/athlete', { width: 390, height: 780 })
  await page.getByTestId('stage-week').waitFor(); await settle(page)
  await save(page, await page.screenshot(), 'today')
  await context.close()
}
// The other three, wide for a desktop and again at a phone's width, so their words stay readable.
for (const [suffix, week, garage] of [['', 700, 660], ['-phone', 390, 390]]) {
{ // This week's stage
  const { page, context } = await open('/athlete', { width: week, height: 1000 })
  await page.getByTestId('stage-week').waitFor()
  await page.addStyleTag({ content: '[data-testid="today-bar"]{display:none}' }); await settle(page) // pinned over the stage on a phone
  await save(page, await page.getByTestId('stage-week').screenshot(), `week${suffix}`)
  await context.close()
}
{ // The bike, part by part
  const { page, context } = await open('/equipment?bike=b1', { width: garage, height: 1100 })
  await page.getByTestId('bike-card').waitFor(); await settle(page)
  await save(page, await page.getByTestId('bike-card').screenshot(), `garage${suffix}`)
  await context.close()
}
{ // The season plan
  const { page, context } = await open('/athlete', { width: week, height: 1100 })
  await page.getByTestId('stage-week').waitFor()
  await page.getByText(suffix ? 'Calendar' : 'Training & Racing Calendar', { exact: true }).click()
  await page.getByRole('button', { name: /details/i }).first().click(); await settle(page)
  await save(page, await page.locator('.card', { hasText: 'Season and races' }).first().screenshot(), `season${suffix}`)
  await context.close()
}
}
await browser.close()
await server.close()
