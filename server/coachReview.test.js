import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const express = require('express')
const { reviewRouter, reviewableWeek, parseReview } = require('./coachReview.cjs')

const ME = 'rider-1'
const OTHER = 'rider-2'

const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const todayUtc = new Date().toISOString().slice(0, 10)
const thisMonday = addDays(todayUtc, -((new Date(`${todayUtc}T00:00:00Z`).getUTCDay() + 6) % 7))
const WEEK = addDays(thisMonday, -14) // a finished week, whatever the time zone
const day = n => addDays(WEEK, n)

// The service-key client: tables of rows and the filters the lookups use. coach_reviews is
// unique per (user_id, week_start), like the table.
function fakeDb(tables) {
  const from = name => {
    const filters = []
    let opts = {}
    let range = null
    let limit = Infinity
    const rows = () => {
      const out = (tables[name] ?? []).filter(r => filters.every(f => f(r)))
      return (range ? out.slice(range[0], range[1] + 1) : out).slice(0, limit)
    }
    const b = {
      select: (_c, o = {}) => { opts = o; return b },
      eq: (k, v) => { filters.push(r => r[k] === v); return b },
      neq: (k, v) => { filters.push(r => r[k] !== v); return b },
      in: (k, vs) => { filters.push(r => vs.includes(r[k])); return b },
      gte: (k, v) => { filters.push(r => r[k] >= v); return b },
      lte: (k, v) => { filters.push(r => r[k] <= v); return b },
      order: () => b,
      limit: n => { limit = n; return b },
      range: (a, z) => { range = [a, z]; return b },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      insert: row => {
        tables[name] ??= []
        if (name === 'coach_reviews' && tables[name].some(r => r.user_id === row.user_id && r.week_start === row.week_start)) {
          return Promise.resolve({ error: { code: '23505', message: 'duplicate' } })
        }
        tables[name].push({ created_at: new Date().toISOString(), ...row })
        return Promise.resolve({ error: null })
      },
      then: (ok, bad) => Promise.resolve(opts.head ? { count: rows().length, error: null } : { data: rows(), error: null }).then(ok, bad),
    }
    return b
  }
  return { from }
}

const ride = (userId, source, date, np, extra = {}) => ({
  user_id: userId, source, external_id: `${source}-${date}`, date, start_time: `${date}T12:00:00Z`,
  sport: 'Ride', sport_type: 'Ride', moving_time_s: 3600, distance_m: 30000, elevation_gain_m: 300,
  avg_hr: 140, max_hr: 170, avg_power: np - 10, normalized_power: np, strain: null, trainer: false, name: 'Morning ride', ...extra,
})

function fakeClient(replies) {
  const requests = []
  return {
    requests,
    messages: { create: async req => { requests.push(structuredClone(req)); const r = replies.shift(); if (r instanceof Error) throw r; return r } },
  }
}
const usage = { input_tokens: 3000, output_tokens: 800, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const reply = (text, stop_reason = 'end_turn') => ({ stop_reason, usage, content: [{ type: 'text', text }] })
const REVIEW = { summary: 'A solid week: 2 rides and you followed the advice on the day you logged.', went_well: 'Recovery held at 70.', watch: null, next_week: 'Add one longer ride on Saturday.' }

let server, base, tables, db, client, made, apiKey, userId
async function start() {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => { req.userId = userId; next() })
  app.use('/api/coach/review', reviewRouter({ getDb: () => db, apiKey, model: 'claude-opus-5-5', makeClient: () => { made++; return client } }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/coach/review`
}
const restart = async () => { server.close(); await start() }
const ask = (week = WEEK) => fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week }) })

beforeEach(async () => {
  tables = {
    app_settings: [{ id: true, coach_enabled: true, coach_daily_cap: 5, coach_monthly_limit_usd: 5 }],
    profiles: [{ id: ME, ftp: 250, weight_kg: '70.00', zones: null, units: 'metric', timezone: 'UTC', race_categories: {}, first_name: 'Secret' }],
    activities: [
      ride(ME, 'zwift', day(1), 200),
      ride(ME, 'strava', day(2), 400, { name: 'From Strava' }),
      ride(ME, 'upload', day(5), 220),
      ride(ME, 'zwift', day(9), 230), // next week
      ride(OTHER, 'zwift', day(3), 300),
    ],
    recovery_days: [{ user_id: ME, date: day(2), source: 'whoop', recovery_score: 70, hrv_ms: 80, resting_hr: 50, sleep_hours: '7.50', sleep_performance: 90, strain: '12.1' }],
    schedule_days: [{ user_id: ME, date: day(1), stress: 'low', injury: 'none', logged_at: 'x', readiness: { score: 72 }, choice: { option: 'plan', kind: 'endurance', label: 'Endurance', minutes: 60, tss: 50 }, blocks: [{ label: 'Doctor appointment' }] }],
    races: [],
    coach_memory: [{ id: 1, user_id: ME, fact: 'Long rides on Saturdays', source: 'you', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }],
    coach_feedback: [],
    coach_usage: [],
    coach_reviews: [],
  }
  db = fakeDb(tables)
  client = fakeClient([reply(JSON.stringify(REVIEW))])
  made = 0
  apiKey = 'test-key'
  userId = ME
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe("the coach's weekly review (CIQ-74)", () => {
  it('is off without a key or the switch, and calls nobody', async () => {
    apiKey = undefined
    await restart()
    expect((await ask()).status).toBe(503)
    apiKey = 'test-key'
    tables.app_settings[0].coach_enabled = false
    await restart()
    const res = await ask()
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: 'Coach is off', off: true })
    expect(made).toBe(0)
  })

  it('needs a rider and a finished Monday-to-Sunday week', async () => {
    expect((await ask(addDays(thisMonday, 7))).status).toBe(400) // not over yet (this week can be over by Sunday in UTC+14)
    expect((await ask(day(1))).status).toBe(400)     // not a Monday
    expect((await ask(addDays(WEEK, -7 * 9))).status).toBe(400) // too long ago
    userId = undefined
    expect((await ask()).status).toBe(401)
    expect(client.requests).toHaveLength(0)
  })

  it('writes a week once and saves it; asking again returns the saved review, even at the cap', async () => {
    const first = await (await ask()).json()
    expect(first).toMatchObject({ saved: false, review: { week_start: WEEK, ...REVIEW, model: 'claude-opus-5-5' } })
    expect(tables.coach_reviews).toHaveLength(1)
    expect(tables.coach_reviews[0]).toMatchObject({ user_id: ME, week_start: WEEK, ...REVIEW })
    expect(tables.coach_usage).toHaveLength(1)
    expect(tables.coach_usage[0]).toMatchObject({ user_id: ME, job: 'review', lookups: ['review'] })
    tables.app_settings[0].coach_daily_cap = 1
    const again = await (await ask()).json()
    expect(again).toMatchObject({ saved: true, review: { week_start: WEEK, summary: REVIEW.summary } })
    expect(client.requests).toHaveLength(1)
  })

  it("sends Claude the week from the lookups: never Strava's rides, names, titles or schedule blocks", async () => {
    await ask()
    const req = client.requests[0]
    expect(req).toMatchObject({ model: 'claude-opus-5-5', thinking: { type: 'adaptive' }, output_config: { effort: 'medium' } })
    expect(req.cache_control).toBeUndefined() // one call, nothing to read back
    const facts = JSON.parse(req.messages[0].content)
    expect(facts.week).toEqual({ start: WEEK, end: day(6) })
    expect(facts.rides.map(r => [r.date, r.source])).toEqual([[day(1), 'zwift'], [day(5), 'upload']])
    expect(facts.logged_days).toHaveLength(1)
    expect(facts.recovery[0].recovery_score).toBe(70)
    expect(facts.memories[0].fact).toBe('Long rides on Saturdays')
    expect(facts.fitness.end).toMatchObject({ ctl: expect.any(Number), tsb: expect.any(Number) })
    const text = JSON.stringify(req)
    for (const word of ['strava', 'From Strava', 'Morning ride', 'Secret', 'Doctor appointment', '"tss":400']) expect(text).not.toContain(word)
  })

  it('has nothing to review in a week with nothing the coach may read', async () => {
    tables.activities = [ride(ME, 'strava', day(2), 200)]
    tables.recovery_days = []
    tables.schedule_days = []
    const res = await ask()
    expect(res.status).toBe(409)
    expect(client.requests).toHaveLength(0)
  })

  it("saves nothing when Claude's reply can't be read", async () => {
    client = fakeClient([reply('Sorry.'), reply(JSON.stringify(REVIEW), 'max_tokens')])
    await restart()
    expect((await ask()).status).toBe(502)
    expect((await ask()).status).toBe(502)
    expect(tables.coach_reviews).toHaveLength(0)
    expect(tables.coach_usage).toHaveLength(2)
  })

  it('waits for a review being written overnight instead of paying twice (CIQ-154)', async () => {
    tables.coach_batch_items = [{ id: 1, batch_id: 'b1', custom_id: 'r-1', user_id: ME, week_start: WEEK, status: 'pending' }]
    const res = await ask()
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ pending: true, error: 'Your review is being written overnight' })
    expect(client.requests).toHaveLength(0)
    tables.coach_batch_items[0].status = 'failed' // the overnight one failed: the rider can ask
    expect((await ask()).status).toBe(200)
    expect(client.requests).toHaveLength(1)
  })

  it('keeps the first review when two are written at once', async () => {
    client = fakeClient([reply(JSON.stringify(REVIEW)), reply(JSON.stringify({ ...REVIEW, summary: 'Second' }))])
    await restart()
    await Promise.all([ask(), ask()])
    expect(tables.coach_reviews).toHaveLength(1)
  })
})

describe('coachReview helpers', () => {
  it('reviewableWeek: a Monday, finished, at most 8 weeks back', () => {
    const now = new Date('2026-12-14T12:00:00Z') // a Monday
    expect(reviewableWeek('2026-12-07', now)).toBe(true)
    expect(reviewableWeek('2026-12-14', now)).toBe(false)
    expect(reviewableWeek('2026-12-08', now)).toBe(false)
    expect(reviewableWeek('2026-10-19', now)).toBe(true)
    expect(reviewableWeek('2026-10-12', now)).toBe(false)
    expect(reviewableWeek('nope', now)).toBe(false)
    // Sunday evening in UTC: the week is over in UTC+14 already
    expect(reviewableWeek('2026-12-07', new Date('2026-12-13T11:00:00Z'))).toBe(true)
    expect(reviewableWeek('2026-12-07', new Date('2026-12-13T09:00:00Z'))).toBe(false)
  })
  it('parseReview reads JSON, fenced or not', () => {
    expect(parseReview('```json\n{"summary":"A","went_well":null,"watch":"W","next_week":"N"}\n```'))
      .toEqual({ summary: 'A', went_well: null, watch: 'W', next_week: 'N' })
    expect(parseReview('{"went_well":"x"}')).toBeNull()
    expect(parseReview('nope')).toBeNull()
  })
})
