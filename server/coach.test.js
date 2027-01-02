import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const express = require('express')
const { coachRouter, historyTurns } = require('./coach.cjs')
const { costUsd, periodStarts, JOBS, jobModel, spendByJob, recordUsage } = require('./coachLimits.cjs')
const { handoverRule, LONG_LOOKUP_DAYS } = require('./coach.cjs')
const { runLookup, COACH_TOOLS, dateRange, lookupLabel } = require('./coachData.cjs')

const ME = 'rider-1'
const OTHER = 'rider-2'

// An in-memory service-key client: tables of rows, the filters the coach uses, insert / upsert.
// ignoreNeq: a database that ignores `neq`, to prove the code drops Strava rows on its own too.
function fakeDb(tables, { ignoreNeq = false } = {}) {
  const reads = []
  const from = name => {
    const filters = []
    let opts = {}
    let limit = Infinity
    let range = null
    let sort = null
    const rows = () => {
      let out = (tables[name] ?? []).filter(r => filters.every(f => f(r)))
      if (sort) out = [...out].sort((a, z) => (a[sort.k] < z[sort.k] ? -1 : 1) * (sort.asc ? 1 : -1))
      if (range) out = out.slice(range[0], range[1] + 1)
      return out.slice(0, limit)
    }
    const b = {
      select: (_cols, o = {}) => { opts = o; reads.push(name); return b },
      eq: (k, v) => { filters.push(r => r[k] === v); return b },
      neq: (k, v) => { if (!ignoreNeq) filters.push(r => r[k] !== v); return b },
      in: (k, vs) => { filters.push(r => vs.includes(r[k])); return b },
      gte: (k, v) => { filters.push(r => r[k] >= v); return b },
      lte: (k, v) => { filters.push(r => r[k] <= v); return b },
      order: (k, o = {}) => { if (k === 'id' || k === 'created_at' || k === 'start_date') sort = { k, asc: o.ascending !== false }; return b },
      limit: n => { limit = n; return b },
      range: (a, z) => { range = [a, z]; return b },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      insert: row => {
        const added = []
        for (const r of [row].flat()) { tables[name] ??= []; const x = { id: tables[name].length + 1, created_at: new Date().toISOString(), ...r }; tables[name].push(x); added.push(x) }
        const done = Promise.resolve({ error: null })
        return { select: () => Promise.resolve({ data: added, error: null }), then: (ok, bad) => done.then(ok, bad) }
      },
      upsert: row => { tables[name] = [{ ...(tables[name]?.[0] ?? {}), ...row }]; return Promise.resolve({ error: null }) },
      then: (ok, bad) => Promise.resolve(opts.head ? { count: rows().length, data: null, error: null } : { data: rows(), error: null }).then(ok, bad),
    }
    return b
  }
  return { from, reads, tables }
}

const ride = (userId, source, date, np, extra = {}) => ({
  user_id: userId, source, external_id: `${source}-${date}`, date, start_time: `${date}T${source === 'strava' ? '07' : '12'}:00:00Z`,
  sport: 'Ride', sport_type: 'Ride', moving_time_s: 3600, distance_m: 30000, elevation_gain_m: 300,
  avg_hr: 140, max_hr: 170, avg_power: np - 10, normalized_power: np, strain: null, trainer: false, name: 'Morning ride', ...extra,
})

function data() {
  const today = new Date().toISOString().slice(0, 10)
  const d = n => { const x = new Date(); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10) }
  return {
    today, d,
    tables: {
      app_settings: [{ id: true, coach_enabled: true, coach_daily_cap: 3, coach_monthly_limit_usd: 5 }],
      entitlements: [{ user_id: ME, tier: 'base', source: 'beta', starts_at: null, ends_at: null }],
      profiles: [{ id: ME, ftp: 250, weight_kg: '70.00', zones: null, units: 'metric', timezone: 'UTC', race_categories: {}, first_name: 'Secret' }],
      activities: [
        ride(ME, 'zwift', d(3), 200),
        ride(ME, 'strava', d(2), 400, { name: 'From Strava' }), // Strava only
        ride(ME, 'strava', d(3), 200),                            // Strava's copy of the Zwift ride
        ride(ME, 'upload', d(1), 220),
        ride(ME, 'garmin', d(4), 380, { name: 'From Garmin' }), // Garmin Connect: never to AI (CIQ-39)
        ride(ME, 'wahoo', d(5), 360, { name: 'From Wahoo' }), // Wahoo: not to AI until its terms are read (CIQ-149)
        ride(OTHER, 'zwift', d(1), 300),
      ],
      recovery_days: [{ user_id: ME, date: d(1), source: 'whoop', recovery_score: 70, hrv_ms: 80, resting_hr: 50, sleep_hours: '7.50', sleep_performance: 90, strain: '12.1' }],
      schedule_days: [
        { user_id: ME, date: d(1), modifiers: { stress: 'mild', injury: 'none' }, readiness: { score: 72, recovery: 66, phase: 'build', cap: null, availHours: 1.5, parts: [{ group: 'past', key: 'fresh', score: 90, weight: 0.25 }, { group: 'past', key: 'form', score: 60, weight: 0.25 }, { group: 'present', key: 'recovery', score: 70, weight: 0.3 }, { group: 'present', key: 'life', score: 70, weight: 0.2 }], life: [{ key: 'stress', points: -20 }, { key: 'calendar', points: -10 }], rec: { kind: 'endurance', label: 'Endurance' } }, choice: { option: 'plan', kind: 'endurance', label: 'Endurance', minutes: 60, tss: 50 }, blocks: [{ label: 'Doctor appointment' }] },
        { user_id: ME, date: d(2), modifiers: {}, readiness: null, choice: null },
      ],
      races: [{ user_id: ME, name: 'Spring Crit', date: '2999-04-01', priority: 'A', event_type: 'Crit', distance: '40 km' }],
      coach_usage: [],
      coach_messages: [],
      coach_memory: [
        { id: 1, user_id: ME, fact: 'Long rides on Saturdays', source: 'you', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-03T10:00:00Z' },
        { id: 2, user_id: OTHER, fact: 'Not mine', source: 'you', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' },
        { id: 3, user_id: ME, fact: 'Knee niggle, avoid big gears', source: 'you', created_at: '2026-12-05T10:00:00Z', updated_at: '2026-12-05T10:00:00Z' },
      ],
      coach_feedback: [
        { user_id: ME, created_at: '2026-12-02T10:00:00Z', kind: 'answer', rating: -1, excerpt: 'Too long an answer' },
        { user_id: ME, created_at: '2026-12-06T10:00:00Z', kind: 'story', rating: 1, excerpt: 'Short and clear' },
        { user_id: OTHER, created_at: '2026-12-07T10:00:00Z', kind: 'take', rating: 1, excerpt: 'Someone else' },
      ],
    },
  }
}

// A fake Claude: replies are handed out in order; every request is kept.
function fakeClient(replies) {
  const requests = []
  return {
    requests,
    messages: { create: async req => { requests.push(structuredClone(req)); const r = replies.shift(); if (r instanceof Error) throw r; return r } },
  }
}
const usage = (i, o) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 })
const toolUse = (name, input = {}) => ({ stop_reason: 'tool_use', usage: usage(1000, 100), content: [{ type: 'tool_use', id: `t-${name}`, name, input }] })
const answer = text => ({ stop_reason: 'end_turn', usage: usage(2000, 300), content: [{ type: 'text', text }] })

let server, base, db, client, made, apiKey, userId
// firstModel: the same as the chat model = one pass, as before CIQ-153; the hand-over tests
// start the router with Haiku first.
async function start(firstModel = 'claude-opus-5-5') {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => { req.userId = userId; next() })
  app.use('/api/coach', coachRouter({ getDb: () => db, apiKey, model: 'claude-opus-5-5', firstModel, makeClient: () => { made++; return client } }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/coach`
}
const ask = question => fetch(`${base}/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) })

let fixture
beforeEach(async () => {
  fixture = data()
  db = fakeDb(fixture.tables)
  client = fakeClient([])
  made = 0
  apiKey = 'test-key'
  userId = ME
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe('the coach is off by default (CIQ-70)', () => {
  it('answers "Coach is off" without a key, and makes no outside call', async () => {
    apiKey = undefined
    server.close(); await start()
    const r = await ask('How am I doing?')
    expect(r.status).toBe(503)
    expect(await r.json()).toMatchObject({ error: 'Coach is off', off: true })
    expect(made).toBe(0)
    expect(db.reads).toEqual([]) // asking reads nothing, not even the settings
    // The status still says what's left of the rider's allowance (CIQ-160), from counts only.
    expect(await (await fetch(`${base}/status`)).json()).toMatchObject({ on: false, reason: 'off', message: 'Coach is off', tier: 'base', allowance: { limit: 100, used: 0, left: 100 } })
    expect(db.reads).not.toContain('coach_messages')
    expect(made).toBe(0)
  })

  it('answers "Coach is off" with a key while the owner\'s switch is off', async () => {
    fixture.tables.app_settings = [{ id: true, coach_enabled: false, coach_daily_cap: 20, coach_monthly_limit_usd: 0 }]
    expect(await (await fetch(`${base}/status`)).json()).toMatchObject({ on: false, message: 'Coach is off' })
    expect((await ask('How am I doing?')).status).toBe(503)
    fixture.tables.app_settings = []
    expect((await ask('How am I doing?')).status).toBe(503) // no settings row = off
    expect(made).toBe(0)
    expect(client.requests).toEqual([])
  })

  it('stays off with a model it has no price for', async () => {
    server.close()
    const app = express()
    app.use(express.json())
    app.use((req, _res, next) => { req.userId = ME; next() })
    app.use('/api/coach', coachRouter({ getDb: () => db, apiKey, model: 'claude-unknown', makeClient: () => { made++; return client } }))
    await new Promise(r => { server = app.listen(0, r) })
    base = `http://127.0.0.1:${server.address().port}/api/coach`
    expect(await (await fetch(`${base}/status`)).json()).toMatchObject({ on: false, reason: 'model' })
    expect(made).toBe(0)
  })

  it('needs a signed-in rider', async () => {
    userId = null
    expect((await ask('Hi')).status).toBe(401)
    expect(await (await fetch(`${base}/status`)).json()).toMatchObject({ on: false })
  })
})

describe('spending guards', () => {
  it('stops a rider at the daily cap before calling Claude', async () => {
    const now = new Date().toISOString()
    fixture.tables.coach_usage = [1, 2, 3].map(() => ({ user_id: ME, created_at: now, cost_usd: 0.01 }))
    fixture.tables.coach_usage.push({ user_id: OTHER, created_at: now, cost_usd: 0.01 })
    const r = await ask('How am I doing?')
    expect(r.status).toBe(429)
    expect(await r.json()).toMatchObject({ reason: 'daily' })
    expect(made).toBe(0)

    userId = OTHER // another rider's questions don't count against this one
    client = fakeClient([answer('Fine.')])
    expect((await ask('How am I doing?')).status).toBe(200)
  })

  it('stops everyone at the monthly limit, and a $0 limit means no spending', async () => {
    fixture.tables.coach_usage = [{ user_id: OTHER, created_at: new Date().toISOString(), cost_usd: '5.000000' }]
    expect(await (await ask('How am I doing?')).json()).toMatchObject({ reason: 'monthly' })
    fixture.tables.coach_usage = [{ user_id: OTHER, created_at: '2000-01-01T00:00:00Z', cost_usd: 100 }] // an earlier month
    fixture.tables.app_settings[0].coach_monthly_limit_usd = 0
    expect(await (await ask('How am I doing?')).json()).toMatchObject({ reason: 'monthly' })
    expect(made).toBe(0)
  })

  it('counts cost from the token prices', () => {
    expect(costUsd('claude-opus-5-5', { input_tokens: 1e6, output_tokens: 1e5, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e5 })).toBe(4 + 2 + 0.2 + 0.5)
    expect(costUsd('claude-haiku-5-5', usage(1e6, 1e6))).toBe(0.6)
    expect(() => costUsd('claude-unknown', usage(1, 1))).toThrow()
  })

  it('has a model and an effort for each job (CIQ-151)', () => {
    expect(Object.fromEntries(Object.keys(JOBS).map(j => [j, [jobModel(j, {}), JOBS[j].effort]]))).toEqual({
      chat: ['claude-sonnet-5-5', 'low'], chat_first: ['claude-haiku-5-5', 'low'], review: ['claude-sonnet-5-5', 'medium'], plan: ['claude-sonnet-5-5', 'medium'],
    })
    expect(jobModel('review', { REVIEW_MODEL: 'claude-opus-5-5' })).toBe('claude-opus-5-5')
    expect(JOBS.story).toBeUndefined() // the old Overview's AI wording is gone (CIQ-264)
    expect(jobModel('chat', { COACH_MODEL: 'claude-opus-5-5' })).toBe('claude-sonnet-5-5') // the old one setting is gone
    for (const j of Object.keys(JOBS)) expect(costUsd(jobModel(j, {}), usage(1, 1))).toBeGreaterThan(0) // every default has a price
  })

  it('records the job and refuses one it does not know', async () => {
    const rows = []
    const db = { from: () => ({ insert: async r => { rows.push(r); return { error: null } } }) }
    await recordUsage(db, { userId: ME, job: 'story', model: 'claude-haiku-5-5', usage: { input_tokens: 10, cache_read_input_tokens: 600 }, lookups: ['story'] })
    expect(rows[0]).toMatchObject({ job: 'story', cache_read_tokens: 600 })
    await expect(recordUsage(db, { userId: ME, job: 'nope', model: 'claude-haiku-5-5', usage: {}, lookups: [] })).rejects.toThrow(/Unknown AI job/)
  })

  it('adds up this month by job, cache reads apart', () => {
    const by = spendByJob([
      { job: 'chat', cost_usd: '0.01', input_tokens: 100, output_tokens: 10, cache_read_tokens: 1500, cache_write_tokens: 0 },
      { job: 'chat', cost_usd: '0.02', input_tokens: 200, output_tokens: 20, cache_read_tokens: 0, cache_write_tokens: 1500 },
      { job: 'story', cost_usd: '0.0005', input_tokens: 300, output_tokens: 50, cache_read_tokens: 0, cache_write_tokens: 0 },
      { job: 'odd', cost_usd: '9' },
    ])
    expect(Object.keys(by)).toEqual(['chat', 'story', 'review', 'plan_read', 'plan_build'])
    expect(by.chat).toEqual({ calls: 2, handedOver: 0, costUsd: 0.03, inputTokens: 300, outputTokens: 30, cacheReadTokens: 1500, cacheWriteTokens: 1500 })
    expect(by.story.costUsd).toBe(0.0005)
    expect(by.review.calls).toBe(0)
  })

  it('periods start at UTC midnight and the 1st of the month', () => {
    expect(periodStarts(new Date('2026-12-11T15:30:00Z'))).toEqual({ day: '2026-12-11T00:00:00.000Z', month: '2026-12-01T00:00:00.000Z' })
  })
})

describe('asking the coach', () => {
  it('runs the lookups Claude asks for, answers, and records the tokens and cost', async () => {
    client = fakeClient([toolUse('get_rides', { start: fixture.d(7), end: fixture.today }), answer('Ride easy today.')])
    const r = await ask('  Should I ride hard today?  ')
    expect(await r.json()).toEqual({ answer: 'Ride easy today.', lookups: ['get_rides'], seen: [lookupLabel('get_rides', { start: fixture.d(7), end: fixture.today })], stopped: 'end_turn', saved: true, ids: { question: 1, answer: 2 }, allowance: expect.objectContaining({ limit: 100, used: 1, left: 99 }) })

    const [first, second] = client.requests
    expect(first.model).toBe('claude-opus-5-5')
    expect(first.thinking).toEqual({ type: 'adaptive' })
    expect(first.output_config).toEqual({ effort: 'low' })
    expect(first.system.at(-1).cache_control).toEqual({ type: 'ephemeral' })
    expect(first.cache_control).toEqual({ type: 'ephemeral' }) // the loop's tail is cached too
    expect(first.tools.map(t => t.name)).toEqual(COACH_TOOLS.map(t => t.name))
    expect(first.messages[0].content).toContain('Should I ride hard today?')
    expect(second.messages[1]).toEqual({ role: 'assistant', content: toolUse('get_rides').content.map(b => ({ ...b, input: { start: fixture.d(7), end: fixture.today } })) })
    const result = second.messages[2].content[0]
    expect(result).toMatchObject({ type: 'tool_result', tool_use_id: 't-get_rides' })
    expect(JSON.parse(result.content).rides.map(x => x.source)).toEqual(['zwift', 'upload'])

    expect(fixture.tables.coach_usage).toHaveLength(1)
    expect(fixture.tables.coach_usage[0]).toMatchObject({
      user_id: ME, job: 'chat', model: 'claude-opus-5-5', input_tokens: 3000, output_tokens: 400, lookups: ['get_rides'], cost_usd: costUsd('claude-opus-5-5', usage(3000, 400)), tier: 'base',
    })
  })

  it('handles a refusal and a failed call, and still counts what was spent', async () => {
    client = fakeClient([{ stop_reason: 'refusal', usage: usage(500, 0), content: [] }])
    expect(await (await ask('Something odd')).json()).toMatchObject({ stopped: 'refusal', answer: expect.stringMatching(/can't help/) })
    client = fakeClient([toolUse('get_profile'), Object.assign(new Error('overloaded'), { status: 529 })])
    server.close(); await start() // a fresh router, so it picks up the new fake client
    expect((await ask('How am I doing?')).status).toBe(502)
    expect(fixture.tables.coach_usage.map(u => u.input_tokens)).toEqual([500, 1000])
  })

  it('stops after too many lookups', async () => {
    client = fakeClient(Array.from({ length: 6 }, () => toolUse('get_profile')))
    expect(await (await ask('Loop')).json()).toMatchObject({ stopped: 'turns', lookups: Array(6).fill('get_profile') })
    expect(client.requests).toHaveLength(6)
  })

  it('saves the conversation and sends the last few messages with the next question (CIQ-72)', async () => {
    client = fakeClient([toolUse('get_recovery', { start: '2026-12-01', end: '2026-12-07' }), answer('Recovery dipped mid-week.'), answer('Yes: keep Saturday easy.')])
    await ask('Why was readiness low this week?')
    expect(fixture.tables.coach_messages.map(m => [m.user_id, m.role, m.body])).toEqual([
      [ME, 'rider', 'Why was readiness low this week?'],
      [ME, 'coach', 'Recovery dipped mid-week.'],
    ])
    expect(fixture.tables.coach_messages[1]).toMatchObject({ seen: ['recovery 1–7 Dec'], stopped: 'end_turn' })
    fixture.tables.coach_messages.push({ id: 99, user_id: OTHER, role: 'rider', body: 'Not mine' })
    await ask('Should I ease off then?')
    const last = client.requests.at(-1).messages
    expect(last.map(m => m.role)).toEqual(['user', 'assistant', 'user'])
    expect(last[0].content).toBe('Why was readiness low this week?')
    expect(last[1].content).toBe('Recovery dipped mid-week.')
    expect(last[2].content).toContain('Should I ease off then?')
    expect(JSON.stringify(last)).not.toContain('Not mine')
    expect(fixture.tables.coach_messages.filter(m => m.user_id === ME)).toHaveLength(4)
  })

  it("doesn't save a question the coach couldn't answer", async () => {
    client = fakeClient([Object.assign(new Error('overloaded'), { status: 529 })])
    expect((await ask('Anything?')).status).toBe(502)
    expect(fixture.tables.coach_messages).toHaveLength(0)
  })

  it('lookupLabel says what was read in plain words', () => {
    expect(lookupLabel('get_rides', { start: '2026-12-01', end: '2026-12-07' })).toBe('rides 1–7 Dec')
    expect(lookupLabel('get_recovery', {}, '2026-12-11')).toBe('recovery 14 Nov–11 Dec')
    expect(lookupLabel('get_fitness', { start: '2025-12-20', end: '2026-01-05' })).toBe('fitness / fatigue / form 20 Dec–5 Jan 2026')
    expect(lookupLabel('get_readiness_journal', { start: '2026-12-05', end: '2026-12-05' })).toBe('readiness journal 5 Dec')
    expect(lookupLabel('get_profile')).toBe('your profile')
    expect(lookupLabel('get_upcoming_races')).toBe('upcoming races')
    expect(lookupLabel('get_rides', { start: 'nope' })).toBeNull()
    expect(lookupLabel('get_secrets')).toBeNull()
  })

  it('historyTurns starts with a question, alternates and keeps at most the cut text', () => {
    const turns = historyTurns([
      { role: 'coach', body: 'orphan answer' },
      { role: 'rider', body: 'q1' }, { role: 'coach', body: 'a'.repeat(5000) },
      { role: 'rider', body: 'q2 lost' }, { role: 'rider', body: 'q3' }, { role: 'coach', body: 'a3' },
      { role: 'rider', body: 'unanswered' },
    ])
    expect(turns.map(t => [t.role, t.content.slice(0, 3)])).toEqual([['user', 'q1'], ['assistant', 'aaa'], ['user', 'q3'], ['assistant', 'a3']])
    expect(turns[1].content).toHaveLength(4000)
  })

  it('refuses an empty or very long question', async () => {
    expect((await ask(' ')).status).toBe(400)
    expect((await ask('x'.repeat(2001))).status).toBe(400)
    expect(made).toBe(0)
  })
})

describe('the lookups', () => {
  const ctx = () => ({ db, userId: ME, today: fixture.today })
  const run = async (name, input) => JSON.parse((await runLookup(ctx(), name, input)).content)

  it('never pass on anything from Strava, even if the database returned it', async () => {
    db = fakeDb(fixture.tables, { ignoreNeq: true })
    const range = { start: fixture.d(30), end: fixture.today }
    for (const { name } of COACH_TOOLS) {
      const text = (await runLookup(ctx(), name, range)).content
      expect(text).not.toMatch(/strava/i)
      expect(text).not.toMatch(/garmin/i)
      expect(text).not.toMatch(/wahoo/i)
      expect(text).not.toContain('From Strava')
    }
    // Fitness counts the Zwift and upload rides only: no load on the Strava-only day.
    const fitness = await run('get_fitness', range)
    const byDate = Object.fromEntries(fitness.days.map(x => [x.date, x.tss]))
    expect(byDate[fixture.d(2)]).toBe(0)
    expect(byDate[fixture.d(5)] ?? 0).toBe(0) // the Wahoo ride: no load (before the first counted ride)
    expect(byDate[fixture.d(3)]).toBe(64) // the Zwift ride at FTP 250: 1 h at IF 0.8
    expect(byDate[fixture.d(1)]).toBeGreaterThan(0)
  })

  it('read only the rider\'s own rows, and leave out personal details', async () => {
    const rides = await run('get_rides', { start: fixture.d(30), end: fixture.today })
    expect(rides.rides).toHaveLength(2)
    expect(rides.rides[0]).toMatchObject({ source: 'zwift', moving_min: 60, distance_km: 30, tss: 64, intensity_factor: 0.8 })
    expect(JSON.stringify(rides)).not.toContain('Morning ride')

    const profile = await run('get_profile')
    expect(profile).toEqual({ ftp: 250, weight_kg: 70, zones: null, units: 'metric', timezone: 'UTC', race_categories: {} })

    const journal = await run('get_readiness_journal', { start: fixture.d(30) })
    expect(journal.days).toEqual([{ date: fixture.d(1), stress: 'mild', injury: 'none', illness: 'none', readiness: { score: 74, recovery: 66, parts: [{ key: 'recovery', score: 70 }, { key: 'life', score: 80 }], life: [{ key: 'stress', points: -20 }], phase: 'build', advice: null }, picked: { option: 'plan', kind: 'endurance', label: 'Endurance', minutes: 60, tss: 50 } }])
    expect(JSON.stringify(journal)).not.toContain('Doctor')
    // CIQ-265: nothing worked out from the calendar reaches the coach (Google's Limited Use).
    expect(JSON.stringify(journal)).not.toMatch(/calendar|available_hours/)

    expect((await run('get_recovery', { start: fixture.d(30) })).days[0]).toMatchObject({ recovery_score: 70, sleep_hours: 7.5, strain: 12.1 })
    expect((await run('get_upcoming_races')).races).toEqual([{ name: 'Spring Crit', date: '2999-04-01', priority: 'A', event_type: 'Crit', distance: '40 km' }])
  })

  it('read the training plan: sessions with steps, targets and time off, no notes (CIQ-280)', async () => {
    const tables = {
      workouts: [
        { user_id: ME, date: fixture.d(-2), kind: 'bike', name: 'Threshold', plan_id: 'p1', key_session: true,
          structure: { totalMin: 20, notes: 'Ride past the clinic', blocks: [{ type: 'hard_easy', sets: 1, workMin: 10, workFtpPct: 100, restMin: 10, restFtpPct: 50 }] } },
        { user_id: ME, date: fixture.d(-3), kind: 'plan', name: 'Flight to Denver', structure: {} },
        { user_id: OTHER, date: fixture.d(-2), kind: 'bike', name: 'Not mine', structure: {} },
      ],
      training_plans: [{ user_id: ME, active: true, name: 'Spring build', start_date: fixture.d(7), weeks_count: 8, phases: [{ name: 'Build', startWeek: 1, endWeek: 4, focus: 'FTP' }], weeks: [{ week: 1, tssTarget: 300, note: 'private' }] }],
      schedule_days: [{ user_id: ME, date: fixture.d(1), modifiers: { timeOff: { illness: { days: 3, mode: 'off' } } } }],
    }
    const c = { db: fakeDb(tables), userId: ME, today: fixture.today }
    const text = (await runLookup(c, 'get_training_plan', {})).content
    const out = JSON.parse(text)
    expect(out.sessions).toHaveLength(1)
    expect(out.sessions[0]).toMatchObject({ name: 'Threshold', minutes: 20, key_session: true, from_plan: true })
    expect(out.sessions[0].steps).toEqual([{ minutes: 10, pct_ftp: 100 }, { minutes: 10, pct_ftp: 50 }])
    expect(out.sessions[0].planned_tss).toBeGreaterThan(15)
    expect(out.plan).toMatchObject({ name: 'Spring build', weekly_tss_targets: [{ week: 1, tss: 300 }], blocks: [{ name: 'Build', focus: 'FTP' }] })
    expect(out.time_off).toMatchObject([{ kind: 'illness', riding: 'none' }])
    expect(text).not.toMatch(/clinic|Denver|private|Not mine/)
    expect(lookupLabel('get_training_plan', {}, fixture.today)).toBe('your training plan')
  })

  it('never pass on Oura data: no Oura days, no recovery on a day Oura scored (CIQ-170)', async () => {
    const tables = {
      recovery_days: [
        { user_id: ME, date: fixture.d(2), source: 'oura', recovery_score: 31, hrv_ms: 22, resting_hr: 61, sleep_hours: '5.10' },
        { user_id: ME, date: fixture.d(3), source: 'whoop', recovery_score: 70, hrv_ms: 80, resting_hr: 50, sleep_hours: '7.50' },
      ],
      schedule_days: [
        { user_id: ME, date: fixture.d(2), modifiers: {}, readiness: { score: 31, recovery: 31, cap: 'recovery', parts: [{ group: 'present', key: 'recovery', score: 46, weight: 0.6 }, { group: 'present', key: 'life', score: 90, weight: 0.4 }] } },
        { user_id: ME, date: fixture.d(3), modifiers: {}, readiness: { score: 76, recovery: 70, parts: [{ group: 'present', key: 'recovery', score: 85, weight: 0.6 }, { group: 'present', key: 'life', score: 62, weight: 0.4 }] } },
      ],
    }
    for (const ignoreNeq of [false, true]) {
      const c = { db: fakeDb(tables, { ignoreNeq }), userId: ME, today: fixture.today }
      const recovery = JSON.parse((await runLookup(c, 'get_recovery', { start: fixture.d(30) })).content)
      expect(recovery.days.map(d => d.source)).toEqual(['whoop'])
      const journal = JSON.parse((await runLookup(c, 'get_readiness_journal', { start: fixture.d(30) })).content)
      const ouraDay = journal.days.find(d => d.date === fixture.d(2))
      expect(ouraDay.readiness).toMatchObject({ score: 90, recovery: null, parts: [{ key: 'life', score: 90 }] })
      // Only the readiness is checked: the day's date (2026-12-31 on some days) can contain the digits looked for.
      expect(JSON.stringify(ouraDay.readiness)).not.toMatch(/31|46/)
      expect(journal.days.find(d => d.date === fixture.d(3)).readiness).toMatchObject({ score: 76, recovery: 70 })
    }
  })

  it('never pass on a Garmin watch\'s health days (CIQ-177)', async () => {
    const tables = {
      recovery_days: [
        { user_id: ME, date: fixture.d(2), source: 'garmin', recovery_score: null, hrv_ms: 23, resting_hr: 59, sleep_hours: '5.20' },
        { user_id: ME, date: fixture.d(3), source: 'whoop', recovery_score: 70, hrv_ms: 80, resting_hr: 50, sleep_hours: '7.50' },
      ],
      schedule_days: [
        { user_id: ME, date: fixture.d(2), modifiers: {}, readiness: { score: 41, recovery: 41, parts: [{ group: 'present', key: 'recovery', score: 47, weight: 0.6 }, { group: 'present', key: 'life', score: 90, weight: 0.4 }] } },
      ],
    }
    for (const ignoreNeq of [false, true]) {
      const c = { db: fakeDb(tables, { ignoreNeq }), userId: ME, today: fixture.today }
      const recovery = JSON.parse((await runLookup(c, 'get_recovery', { start: fixture.d(30) })).content)
      expect(recovery.days.map(d => d.source)).toEqual(['whoop'])
      const journal = JSON.parse((await runLookup(c, 'get_readiness_journal', { start: fixture.d(30) })).content)
      const day = journal.days.find(d => d.date === fixture.d(2))
      expect(day.readiness).toMatchObject({ score: 90, recovery: null })
      expect(JSON.stringify({ ...day, date: null })).not.toMatch(/41|47|23|59/)
    }
  })

  it('leave a Free rider\'s CadenceIQ rides out (CIQ-206)', async () => {
    const tables = { ...fixture.tables, activities: [ride(ME, 'cadenceiq', fixture.d(2), 310, { trainer: true }), ride(ME, 'zwift', fixture.d(3), 200)] }
    const base = { db: fakeDb(tables), userId: ME, today: fixture.today }
    const paid = JSON.parse((await runLookup(base, 'get_rides', {})).content)
    expect(paid.rides.map(r => r.source)).toContain('cadenceiq')
    const free = { ...base, noAiRides: ['cadenceiq'] }
    const rides = JSON.parse((await runLookup(free, 'get_rides', {})).content)
    expect(rides.rides.map(r => r.source)).toEqual(['zwift'])
    const fitness = JSON.parse((await runLookup(free, 'get_fitness', { start: fixture.d(5) })).content)
    expect(fitness.days.find(d => d.date === fixture.d(2)).tss).toBe(0)
  })

  it('read the rider\'s own memories and thumbs, nobody else\'s (CIQ-73)', async () => {
    expect(await run('get_memories')).toEqual({ memories: [
      { fact: 'Long rides on Saturdays', from: 'the rider', added: '2026-12-01', edited: '2026-12-03' },
      { fact: 'Knee niggle, avoid big gears', from: 'the rider', added: '2026-12-05', edited: '2026-12-05' },
    ] })
    expect(await run('get_feedback')).toEqual({ feedback: [
      { date: '2026-12-06', on: 'story', rating: 'up', words: 'Short and clear' },
      { date: '2026-12-02', on: 'answer', rating: 'down', words: 'Too long an answer' },
    ] })
    expect(lookupLabel('get_memories')).toBe('what you asked it to remember')
    expect(COACH_TOOLS.map(t => t.name)).toEqual(expect.arrayContaining(['get_memories', 'get_feedback']))
  })

  it('send a bad date range back to Claude as an error', async () => {
    expect(await runLookup(ctx(), 'get_rides', { start: 'last week' })).toEqual({ content: 'Dates must be YYYY-MM-DD', isError: true })
    expect((await runLookup(ctx(), 'get_rides', { start: '2026-03-01', end: '2026-01-01' })).isError).toBe(true)
    expect((await runLookup(ctx(), 'nope', {})).isError).toBe(true)
    expect(() => dateRange({ start: '2024-01-01', end: '2026-01-01' }, '2026-01-01')).toThrow(/366/)
    expect(dateRange({}, '2026-12-11')).toEqual({ start: '2026-11-14', end: '2026-12-11' })
  })
})

describe('small model first (CIQ-153)', () => {
  const HAIKU = 'claude-haiku-5-5'
  const OPUS = 'claude-opus-5-5'
  const handOver = why => ({ stop_reason: 'tool_use', usage: usage(800, 50), content: [{ type: 'tool_use', id: 't-h', name: 'hand_over', input: { why } }] })
  beforeEach(async () => { server.close(); await start(HAIKU) })

  it('answers an everyday question on the small model, with hand_over offered', async () => {
    client = fakeClient([answer('Easy spin today.')])
    expect(await (await ask('How was my recovery this week?')).json()).toMatchObject({ answer: 'Easy spin today.', stopped: 'end_turn' })
    expect(client.requests).toHaveLength(1)
    const [req] = client.requests
    expect(req.model).toBe(HAIKU)
    expect(req.output_config).toEqual({ effort: 'low' })
    expect(req.tools.map(t => t.name)).toEqual([...COACH_TOOLS.map(t => t.name), 'hand_over'])
    expect(req.system[0].text).toContain('hand_over')
    expect(fixture.tables.coach_usage).toHaveLength(1)
    expect(fixture.tables.coach_usage[0]).toMatchObject({ job: 'chat', model: HAIKU, handover: null, cost_usd: costUsd(HAIKU, usage(2000, 300)) })
  })

  it('hands over when the small model asks, starts afresh, and counts one question with both costs', async () => {
    client = fakeClient([handOver('hard'), answer('Here is the careful answer.')])
    const body = await (await ask('Why does my power fade late in rides?')).json()
    expect(body).toMatchObject({ answer: 'Here is the careful answer.', stopped: 'end_turn' })
    expect(body).not.toHaveProperty('model') // the rider sees one conversation
    const [first, second] = client.requests
    expect(first.model).toBe(HAIKU)
    expect(second.model).toBe(OPUS)
    expect(second.tools.map(t => t.name)).not.toContain('hand_over')
    expect(second.messages).toHaveLength(1) // afresh: nothing from the small model's pass
    expect(fixture.tables.coach_usage).toHaveLength(1) // the daily cap counts questions
    expect(fixture.tables.coach_usage[0]).toMatchObject({
      job: 'chat', model: OPUS, handover: 'asked', input_tokens: 2800, output_tokens: 350,
      cost_usd: Math.round((costUsd(HAIKU, usage(800, 50)) + costUsd(OPUS, usage(2000, 300))) * 1e6) / 1e6,
    })
    expect(fixture.tables.coach_messages.filter(m => m.role === 'coach')).toHaveLength(1)
  })

  it('hands over before running a lookup longer than six weeks', async () => {
    client = fakeClient([toolUse('get_rides', { start: fixture.d(90), end: fixture.today }), answer('Over three months…')])
    await ask('How has my riding gone?')
    expect(client.requests.map(r => r.model)).toEqual([HAIKU, OPUS])
    expect(fixture.tables.coach_usage[0]).toMatchObject({ model: OPUS, handover: 'long' })
  })

  it('sends plan changes, race strategy and long stretches straight to the bigger model', async () => {
    client = fakeClient([answer('Move it to Thursday.')])
    await ask('Can I move my threshold session this week?')
    expect(client.requests.map(r => r.model)).toEqual([OPUS])
    expect(fixture.tables.coach_usage[0]).toMatchObject({ model: OPUS, handover: 'plan' })
  })

  it('still counts both models when the bigger one fails', async () => {
    client = fakeClient([handOver('race'), Object.assign(new Error('overloaded'), { status: 529 })])
    expect((await ask('Anything?')).status).toBe(502)
    expect(fixture.tables.coach_usage[0]).toMatchObject({ model: OPUS, handover: 'asked', input_tokens: 800 })
  })

  it('stays off when the first model has no price', async () => {
    server.close(); await start('claude-unknown')
    client = fakeClient([])
    expect(await (await fetch(`${base}/status`)).json()).toMatchObject({ on: false, reason: 'model' })
  })

  it('knows which questions need the bigger model', () => {
    expect(handoverRule('Should I ride today?')).toBeNull()
    expect(handoverRule('How did the last 2 weeks go?')).toBeNull()
    expect(handoverRule('Compare the last 8 weeks')).toBe('long')
    expect(handoverRule('How has this season gone?')).toBe('long')
    expect(handoverRule('Can you rework my plan around a trip?')).toBe('plan')
    expect(handoverRule("What's my race strategy for Saturday?")).toBe('race')
    expect(handoverRule('Pacing plan for the crit?')).toBe('race')
    expect(LONG_LOOKUP_DAYS).toBe(42)
  })
})

describe('allowances and models by tier (CIQ-160)', () => {
  const chatRow = (userId, created_at, output_tokens = 300) => ({ user_id: userId, job: 'chat', created_at, cost_usd: 0.01, output_tokens })

  it('stops a rider at their tier\'s questions this month, before calling Claude', async () => {
    fixture.tables.app_settings[0].coach_daily_cap = 200
    fixture.tables.entitlements = [] // Free: 3 questions a month
    const now = new Date().toISOString()
    fixture.tables.coach_usage = [chatRow(ME, now), chatRow(ME, now), chatRow(ME, '2000-01-01T00:00:00Z'), chatRow(ME, now, 0)]
    // Last month's question and one that wrote nothing don't count: 2 used, 1 left.
    client = fakeClient([answer('Fine.')])
    const ok = await ask('How am I doing?')
    expect(ok.status).toBe(200)
    expect((await ok.json()).allowance).toMatchObject({ limit: 3, used: 3, left: 0 })
    expect(fixture.tables.coach_usage.at(-1)).toMatchObject({ tier: 'free' })
    // Now the third question is used: the next is stopped, with when they come back.
    const r = await ask('And now?')
    expect(r.status).toBe(429)
    const body = await r.json()
    expect(body).toMatchObject({ reason: 'allowance', off: true, allowance: { limit: 3, left: 0 } })
    // They come back on the 1st of next month, whatever month it is.
    const first = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1))
    const back = first.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })
    expect(body.error).toBe(`You've used your 3 questions this month. They come back on ${back}`)
    expect(made).toBe(1)
    const status = await (await fetch(`${base}/status`)).json()
    expect(status).toMatchObject({ on: false, reason: 'allowance', tier: 'free', allowance: { left: 0 }, plans: { limit: 0 } })
  })

  it('counts only this rider\'s questions and not overnight reviews', async () => {
    const { allowanceLeft } = require('./coachLimits.cjs')
    const now = new Date().toISOString()
    fixture.tables.coach_usage = [chatRow(OTHER, now), chatRow(ME, now), { ...chatRow(ME, now), job: 'review', batch: true }, { ...chatRow(ME, now), job: 'story' }]
    expect(await allowanceLeft({ db, userId: ME, tier: 'base', feature: 'coachChat' })).toMatchObject({ limit: 100, used: 1, left: 99, per: 'questions a month' })
    expect(await allowanceLeft({ db, userId: ME, tier: 'peak', feature: 'coachChat' })).toMatchObject({ limit: 150, used: 1, left: 149 })
  })

  it('counts AI plans since the season started, at most a year back', async () => {
    const { allowanceLeft } = require('./coachLimits.cjs')
    const now = new Date('2027-03-10T12:00:00Z')
    fixture.tables.seasons = [{ user_id: ME, start_date: '2026-01-05' }, { user_id: ME, start_date: '2027-01-05' }, { user_id: ME, start_date: '2027-06-01' }] // the latest that has started counts
    fixture.tables.coach_usage = [
      { user_id: ME, job: 'plan_build', created_at: '2027-02-01T00:00:00Z', output_tokens: 900 },
      { user_id: ME, job: 'plan_read', created_at: '2026-12-01T00:00:00Z', output_tokens: 900 }, // last season
    ]
    expect(await allowanceLeft({ db, userId: ME, tier: 'base', feature: 'aiPlans', now })).toMatchObject({ limit: 2, used: 1, left: 1, since: '2027-01-05T00:00:00.000Z', resets: null })
    expect(await allowanceLeft({ db, userId: ME, tier: 'peak', feature: 'aiPlans', now })).toMatchObject({ limit: null, left: null })
    expect(await allowanceLeft({ db, userId: ME, tier: 'free', feature: 'aiPlans', now })).toMatchObject({ limit: 0, left: 0 })
    fixture.tables.seasons = [] // no season: the last year
    expect((await allowanceLeft({ db, userId: ME, tier: 'base', feature: 'aiPlans', now })).used).toBe(2)
  })

  it('gives Peak the stronger model, and Free and Base the usual one', async () => {
    expect(jobModel('chat', {}, 'peak')).toBe('claude-opus-5-5')
    expect(jobModel('review', {}, 'peak')).toBe('claude-opus-5-5')
    expect(jobModel('plan', {}, 'peak')).toBe('claude-opus-5-5')
    expect(jobModel('chat_first', {}, 'peak')).toBe('claude-haiku-5-5') // small model first, still
    expect(jobModel('chat', {}, 'base')).toBe('claude-sonnet-5-5')
    expect(jobModel('chat', { PEAK_CHAT_MODEL: 'claude-sonnet-5-5' }, 'peak')).toBe('claude-sonnet-5-5')

    server.close()
    const app = express()
    app.use(express.json())
    app.use((req, _res, next) => { req.userId = ME; req.tier = 'peak'; next() }) // as requireFeature() leaves it
    app.use('/api/coach', coachRouter({ getDb: () => db, apiKey, firstModel: 'claude-haiku-5-5', makeClient: () => { made++; return client } }))
    await new Promise(r => { server = app.listen(0, r) })
    base = `http://127.0.0.1:${server.address().port}/api/coach`
    client = fakeClient([answer('Plan it like this.')])
    expect((await ask('Change my training plan for the race')).status).toBe(200) // a plan change goes straight to the bigger model
    expect(client.requests[0].model).toBe('claude-opus-5-5')
    expect(fixture.tables.coach_usage.at(-1)).toMatchObject({ tier: 'peak', model: 'claude-opus-5-5', handover: 'plan' })
  })

  it('records the tier and sums spend per tier for the owner', async () => {
    const { spendByTier } = require('./coachLimits.cjs')
    await expect(recordUsage(db, { userId: ME, job: 'chat', model: 'claude-haiku-5-5', usage: {}, lookups: [], tier: 'gold' })).rejects.toThrow(/Unknown tier/)
    expect(spendByTier([
      { user_id: ME, tier: 'base', cost_usd: '0.02' }, { user_id: ME, tier: 'base', cost_usd: 0.01 },
      { user_id: OTHER, tier: 'peak', cost_usd: 0.05 }, { user_id: OTHER, tier: null, cost_usd: 0.1 },
    ])).toEqual({
      free: { calls: 0, costUsd: 0, riders: 0 }, base: { calls: 2, costUsd: 0.03, riders: 1 },
      peak: { calls: 1, costUsd: 0.05, riders: 1 }, unknown: { calls: 1, costUsd: 0.1, riders: 1 },
    })
  })
})
