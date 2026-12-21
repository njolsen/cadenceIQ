import { describe, it, expect, beforeEach } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { batchWeek, submitWeeklyReviews, collectBatches, runReviewBatches } = require('./reviewBatch.cjs')
const { reviewBatches } = require('./jobs/sync.cjs')
const { costUsd } = require('./coachLimits.cjs')

const ME = 'rider-1'
const OTHER = 'rider-2'
const GONE = 'rider-3'
const MODEL = 'claude-sonnet-5-5'
const MONDAY = new Date('2026-12-14T12:23:00Z')
const WEEK = '2026-12-07'
const day = n => { const d = new Date(`${WEEK}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

// The service-key client: tables of rows, the filters the code uses, and the auth admin list.
function fakeDb(tables, users) {
  let nextId = 100
  const from = name => {
    const filters = []
    let opts = {}
    let patch = null
    const rows = () => (tables[name] ?? []).filter(r => filters.every(f => f(r)))
    const b = {
      select: (_c, o = {}) => { opts = o; return b },
      eq: (k, v) => { filters.push(r => r[k] === v); return b },
      neq: (k, v) => { filters.push(r => r[k] !== v); return b },
      in: (k, vs) => { filters.push(r => vs.includes(r[k])); return b },
      is: (k, v) => { filters.push(r => (r[k] ?? null) === v); return b },
      gte: (k, v) => { filters.push(r => r[k] >= v); return b },
      lte: (k, v) => { filters.push(r => r[k] <= v); return b },
      order: () => b,
      limit: () => b,
      range: () => b,
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      update: p => { patch = p; return b },
      insert: input => {
        tables[name] ??= []
        for (const row of [input].flat()) {
          if (name === 'coach_reviews' && tables[name].some(r => r.user_id === row.user_id && r.week_start === row.week_start)) {
            return Promise.resolve({ error: { code: '23505', message: 'duplicate' } })
          }
          tables[name].push({ id: nextId++, created_at: new Date().toISOString(), ...row })
        }
        return Promise.resolve({ error: null })
      },
      then: (ok, bad) => {
        if (patch) { for (const r of rows()) Object.assign(r, patch); return Promise.resolve({ error: null }).then(ok, bad) }
        return Promise.resolve(opts.head ? { count: rows().length, error: null } : { data: rows(), error: null }).then(ok, bad)
      },
    }
    return b
  }
  return { from, auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } } }
}

const ride = (userId, source, date, np) => ({
  user_id: userId, source, external_id: `${source}-${date}`, date, start_time: `${date}T12:00:00Z`,
  sport: 'Ride', sport_type: 'Ride', moving_time_s: 3600, distance_m: 30000, elevation_gain_m: 300,
  avg_hr: 140, max_hr: 170, avg_power: np - 10, normalized_power: np, strain: null, trainer: false, name: 'Morning ride',
})

const REVIEW = { summary: 'Two rides and a steady week.', went_well: 'You rode on Tuesday.', watch: null, next_week: 'Keep Saturday long.' }
const usage = { input_tokens: 3000, output_tokens: 800, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const message = (text, stop_reason = 'end_turn') => ({ model: MODEL, stop_reason, usage, content: [{ type: 'text', text }] })

// A Batch API client: create records the requests; retrieve answers `status`; results yields `results`.
function fakeClient() {
  const c = {
    created: [], status: 'in_progress', results: [], retrieved: 0,
    messages: { batches: {
      create: async body => { c.created.push(structuredClone(body)); return { id: `msgbatch_${c.created.length}`, processing_status: 'in_progress' } },
      retrieve: async () => { c.retrieved++; return { processing_status: c.status } },
      results: async () => (async function* () { for (const r of c.results) yield r })(),
    } },
  }
  return c
}

let tables, users, db, client
beforeEach(() => {
  users = [{ id: ME }, { id: OTHER }, { id: GONE, banned_until: '2999-01-01T00:00:00Z' }]
  tables = {
    app_settings: [{ id: true, coach_enabled: true, coach_daily_cap: 5, coach_monthly_limit_usd: 5 }],
    profiles: [{ id: ME, ftp: 250, weight_kg: '70.00', units: 'metric', timezone: 'UTC', first_name: 'Secret' }, { id: OTHER, ftp: 200 }, { id: GONE, ftp: 200 }],
    activities: [
      { ...ride(ME, 'zwift', day(1), 200), strain: '11.0' }, ride(ME, 'strava', day(2), 400), ride(ME, 'upload', day(5), 220),
      ride(ME, 'whoop', day(4), 150), // a Whoop workout
      ride(OTHER, 'strava', day(3), 300), // only Strava: nothing the coach may read
      ride(GONE, 'zwift', day(3), 300),
    ],
    recovery_days: [
      { user_id: ME, date: day(2), source: 'whoop', recovery_score: 70, hrv_ms: 80, resting_hr: 50, sleep_hours: '7.50', sleep_performance: 90, strain: '12.1' },
      { user_id: OTHER, date: day(2), source: 'whoop', recovery_score: 40, hrv_ms: 60, resting_hr: 55 },
    ],
    schedule_days: [{ user_id: ME, date: day(2), modifiers: {}, readiness: { score: 72, recovery: 70, parts: [{ group: 'now', key: 'recovery', score: 70, weight: 0.3 }] } }],
    entitlements: [ME, OTHER, GONE].map(user_id => ({ user_id, tier: 'base', source: 'beta', starts_at: '2026-01-01T00:00:00Z', ends_at: null })),
    app_admins: [],
    races: [], coach_memory: [], coach_feedback: [], coach_usage: [], coach_reviews: [], coach_batches: [], coach_batch_items: [],
  }
  db = fakeDb(tables, users)
  client = fakeClient()
})

const submit = (over = {}) => submitWeeklyReviews({ db, client, apiKey: 'test-key', model: MODEL, now: MONDAY, ...over })

describe('weekly reviews overnight (CIQ-154)', () => {
  it('runs on Mondays only, for the week that just ended', () => {
    expect(batchWeek(MONDAY)).toBe(WEEK)
    expect(batchWeek(new Date('2026-12-15T12:23:00Z'))).toBeNull()
    expect(batchWeek(new Date('2026-12-13T12:23:00Z'))).toBeNull()
  })

  it('sends nothing without a key, with the coach off, or on another day', async () => {
    expect(await submit({ apiKey: undefined })).toMatchObject({ submitted: 0, reason: 'off' })
    expect(await submit({ now: new Date('2026-12-16T12:23:00Z') })).toMatchObject({ submitted: 0, reason: 'not_monday' })
    tables.app_settings[0].coach_enabled = false
    expect(await submit()).toMatchObject({ submitted: 0, reason: 'off' })
    expect(client.created).toHaveLength(0)
    let made = 0
    expect(await runReviewBatches({ db, apiKey: undefined, makeClient: () => { made++; return client } })).toEqual({ off: true })
    expect(made).toBe(0)
  })

  it('leaves out riders whose plan has no written reviews (CIQ-158)', async () => {
    tables.entitlements = tables.entitlements.filter(r => r.user_id !== ME)
    expect(await submit()).toMatchObject({ submitted: 0, reason: 'none' })
    tables.app_admins = [{ user_id: ME }] // the owner counts as Peak
    expect(await submit()).toMatchObject({ submitted: 1 })
  })

  it("writes a Peak rider's review on Peak's model, and records the tier (CIQ-160)", async () => {
    tables.entitlements.push({ user_id: ME, tier: 'peak', source: 'owner', starts_at: '2026-01-01T00:00:00Z', ends_at: null })
    expect(await submit({ model: undefined })).toMatchObject({ submitted: 1 })
    expect(client.created[0].requests[0].params.model).toBe('claude-opus-5-5')
    client.status = 'ended'
    client.results = [{ custom_id: 'r-1', result: { type: 'succeeded', message: message(JSON.stringify(REVIEW)) } }]
    await collectBatches({ db, client, model: MODEL })
    expect(tables.coach_usage).toEqual([expect.objectContaining({ user_id: ME, job: 'review', batch: true, tier: 'peak' })])
  })

  it('sends one request per rider with a week of rides the coach may read, never a rider id or Whoop', async () => {
    expect(await submit()).toEqual({ submitted: 1, reason: null })
    expect(client.created).toHaveLength(1)
    const [req] = client.created[0].requests
    expect(req.custom_id).toBe('r-1')
    expect(req.params).toMatchObject({ model: MODEL, thinking: { type: 'adaptive' }, output_config: { effort: 'medium' } })
    expect(req.params.stream).toBeUndefined()
    const facts = JSON.parse(req.params.messages[0].content)
    expect(facts.rides.map(r => r.source)).toEqual(['zwift', 'upload'])
    expect(facts.rides[0].whoop_strain).toBeNull()
    expect(facts.recovery).toEqual([]) // Whoop answers only the rider's own question
    expect(facts.logged_days[0].readiness.recovery).toBeNull()
    const text = JSON.stringify(client.created[0])
    for (const word of [ME, OTHER, GONE, '"whoop"', 'strava', 'Secret', 'Morning ride']) expect(text).not.toContain(word)
    expect(tables.coach_batches).toEqual([expect.objectContaining({ id: 'msgbatch_1', kind: 'review', week_start: WEEK })])
    expect(tables.coach_batch_items).toEqual([expect.objectContaining({ batch_id: 'msgbatch_1', custom_id: 'r-1', user_id: ME, week_start: WEEK })])
  })

  it('skips riders with a review saved or on its way, and riders at a limit', async () => {
    tables.coach_reviews.push({ user_id: ME, week_start: WEEK, summary: 'Written by hand' })
    expect(await submit()).toMatchObject({ submitted: 0, reason: 'none' })
    tables.coach_reviews = []
    await submit()
    expect(await submit()).toMatchObject({ submitted: 0 }) // a second run the same Monday
    expect(client.created).toHaveLength(1)
    tables.coach_batch_items = []
    tables.coach_usage = [{ user_id: OTHER, created_at: MONDAY.toISOString(), cost_usd: 5 }]
    expect(await submit()).toMatchObject({ submitted: 0, reason: 'none' })
  })

  it('saves each finished review at the batch price and marks the item done', async () => {
    await submit()
    expect(await collectBatches({ db, client, model: MODEL })).toEqual({ collected: 0, waiting: 1 })
    expect(tables.coach_reviews).toHaveLength(0)
    client.status = 'ended'
    client.results = [{ custom_id: 'r-1', result: { type: 'succeeded', message: message(JSON.stringify(REVIEW)) } }]
    expect(await collectBatches({ db, client, model: MODEL })).toEqual({ collected: 1, waiting: 0 })
    expect(tables.coach_reviews).toEqual([expect.objectContaining({ user_id: ME, week_start: WEEK, ...REVIEW, model: MODEL })])
    expect(tables.coach_usage).toEqual([expect.objectContaining({ user_id: ME, job: 'review', batch: true, tier: 'base', cost_usd: costUsd(MODEL, usage, { batch: true }) })])
    expect(costUsd(MODEL, usage, { batch: true })).toBeCloseTo(costUsd(MODEL, usage) / 2, 6)
    expect(tables.coach_batch_items[0]).toMatchObject({ status: 'done', finished_at: expect.any(String) })
    expect(tables.coach_batches[0].ended_at).toEqual(expect.any(String))
    // Collected once: the next night reads nothing.
    const before = client.retrieved
    expect(await collectBatches({ db, client, model: MODEL })).toEqual({ collected: 0, waiting: 0 })
    expect(client.retrieved).toBe(before)
  })

  it("marks errored, expired and unreadable results failed, so the rider's button comes back", async () => {
    users.push({ id: 'rider-4' }, { id: 'rider-5' })
    for (const id of ['rider-4', 'rider-5']) {
      tables.activities.push(ride(id, 'zwift', day(2), 210))
      tables.entitlements.push({ user_id: id, tier: 'base', source: 'beta', starts_at: '2026-01-01T00:00:00Z', ends_at: null })
    }
    await submit()
    expect(tables.coach_batch_items.map(i => i.custom_id)).toEqual(['r-1', 'r-2', 'r-3'])
    client.status = 'ended'
    client.results = [
      { custom_id: 'r-1', result: { type: 'errored', error: { type: 'error' } } },
      { custom_id: 'r-2', result: { type: 'succeeded', message: message('Sorry.') } },
    ] // r-3 has no result
    await collectBatches({ db, client, model: MODEL })
    expect(tables.coach_batch_items.map(i => i.status)).toEqual(['failed', 'failed', 'failed'])
    expect(tables.coach_reviews).toHaveLength(0)
    expect(tables.coach_usage).toHaveLength(1) // the unreadable reply was still paid for
  })

  it("keeps the rider's own review when they wrote it meanwhile", async () => {
    await submit()
    tables.coach_reviews.push({ user_id: ME, week_start: WEEK, summary: 'Mine' })
    client.status = 'ended'
    client.results = [{ custom_id: 'r-1', result: { type: 'succeeded', message: message(JSON.stringify(REVIEW)) } }]
    await collectBatches({ db, client, model: MODEL })
    expect(tables.coach_reviews.map(r => r.summary)).toEqual(['Mine'])
    expect(tables.coach_batch_items[0].status).toBe('done')
  })

  it("the nightly job logs outcomes only and counts a failure", async () => {
    expect(await reviewBatches(db, async () => ({ off: true }))).toBe(0)
    expect(await reviewBatches(db, async () => ({ off: false, collected: 1, submitted: 2, waiting: 0 }))).toBe(0)
    expect(await reviewBatches(db, async () => { throw new Error('boom') })).toBe(1)
  })
})
