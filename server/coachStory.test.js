import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'
import { storyFacts, factsKey } from '../src/sections/athlete/overview/aiStory'

const require = createRequire(import.meta.url)
const express = require('express')
const { storyRouter, cleanFacts, parseStory, nearToday } = require('./coachStory.cjs')

const ME = 'rider-1'
const TODAY = new Date().toISOString().slice(0, 10)

// The service-key client: app_settings, schedule_days, coach_usage, with the filters used.
function fakeDb(tables) {
  const from = name => {
    const filters = []
    let head = false, patch = null
    const rows = () => (tables[name] ?? []).filter(r => filters.every(f => f(r)))
    const b = {
      select: (_c, o = {}) => { head = Boolean(o.head); return b },
      update: p => { patch = p; return b },
      eq: (k, v) => { filters.push(r => r[k] === v); return b },
      gte: (k, v) => { filters.push(r => r[k] >= v); return b },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      insert: row => { (tables[name] ??= []).push({ created_at: new Date().toISOString(), ...row }); return Promise.resolve({ error: null }) },
      then: (ok, bad) => {
        if (patch) { rows().forEach(r => Object.assign(r, patch)); return Promise.resolve({ error: null }).then(ok, bad) }
        return Promise.resolve(head ? { count: rows().length, error: null } : { data: rows(), error: null }).then(ok, bad)
      },
    }
    return b
  }
  return { from }
}

function fakeClient(replies) {
  const requests = []
  return {
    requests,
    messages: {
      create: async req => {
        requests.push(structuredClone(req))
        const r = replies.shift()
        if (r instanceof Error) throw r
        return r
      },
    },
  }
}
const usage = { input_tokens: 600, output_tokens: 900, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const reply = (text, stop_reason = 'end_turn') => ({ stop_reason, usage, content: [{ type: 'text', text }] })
const STORY = { today: 'Your body is ready and the evening is free: ride the sweet spot as planned.', take: 'Ride the plan as written.', why: 'HRV is above your usual.' }

// What the browser sends: built from the rules story (aiStory.js), so the same shape.
const FACTS = storyFacts({
  story: { headline: 'Ride your plan from 6:00pm', lines: [], kinds: [] },
  take: { sentence: 'Ride the plan as written.' },
  factors: [{ text: 'HRV 72 ms, above your usual 64' }, { text: 'Slept 7h 40m' }],
  planned: { name: 'Sweet spot 2x15', minutes: 60.2, tss: 61.6 },
  logged: true,
  best: { start: 18, end: 21, duration: 3 },
  race: { name: 'Spring crit', days: 9 },
})

let server, base, db, tables, client, made, apiKey, userId
async function start() {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => { req.userId = userId; next() })
  app.use('/api/coach/story', storyRouter({ getDb: () => db, apiKey, model: 'claude-opus-5-5', makeClient: () => { made++; return client } }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/coach/story`
}
const ask = (body = { date: TODAY, facts: FACTS }) => fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const restart = async () => { server.close(); await start() }

beforeEach(async () => {
  tables = {
    app_settings: [{ id: true, coach_enabled: true, coach_daily_cap: 5, coach_monthly_limit_usd: 5 }],
    schedule_days: [{ user_id: ME, date: TODAY, readiness: { score: 70 }, ai_story: null }],
    coach_usage: [],
  }
  db = fakeDb(tables)
  client = fakeClient([reply(JSON.stringify(STORY))])
  made = 0
  apiKey = 'test-key'
  userId = ME
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe("the coach's wording for the Overview (CIQ-71)", () => {
  it('is off without a key or the switch, and calls nobody', async () => {
    apiKey = undefined
    await restart()
    let res = await ask()
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: 'Coach is off', off: true })
    apiKey = 'test-key'
    tables.app_settings[0].coach_enabled = false
    await restart()
    expect((await ask()).status).toBe(503)
    expect(made).toBe(0)
  })

  it('needs a rider, today and a logged day', async () => {
    expect((await ask({ date: '2020-01-01', facts: FACTS })).status).toBe(400)
    tables.schedule_days[0].readiness = null
    expect((await ask()).status).toBe(409)
    userId = undefined
    expect((await ask()).status).toBe(401)
    expect(client.requests).toHaveLength(0)
  })

  it('writes it once, saves it with its facts, and a reload with the same facts reads the saved one', async () => {
    const first = await (await ask()).json()
    expect(first).toMatchObject({ saved: false, story: { ...STORY, model: 'claude-opus-5-5' } })
    const saved = tables.schedule_days[0].ai_story
    expect(saved).toMatchObject({ ...STORY, facts: cleanFacts(FACTS) })
    // The browser's facts are already in the cleaned shape, so the keys match.
    expect(factsKey(saved.facts)).toBe(factsKey(FACTS))
    expect(tables.coach_usage).toHaveLength(1)
    expect(tables.coach_usage[0]).toMatchObject({ user_id: ME, job: 'story', lookups: ['story'] })
    const again = await (await ask()).json()
    expect(again).toMatchObject({ saved: true, story: STORY })
    expect(client.requests).toHaveLength(1)
    expect(tables.coach_usage).toHaveLength(1)
  })

  it('writes it again when the facts change, and still returns a saved one at the daily cap', async () => {
    await ask()
    tables.app_settings[0].coach_daily_cap = 1
    let res = await ask() // same facts: the saved story, even at the cap
    expect(res.status).toBe(200)
    res = await ask({ date: TODAY, facts: { ...FACTS, call: 'Take the day off' } })
    expect(res.status).toBe(429)
    expect(client.requests).toHaveLength(1)
  })

  it('sends Claude only the known facts, nothing from rides', async () => {
    await ask({ date: TODAY, facts: { ...FACTS, rides: [{ source: 'strava', tss: 120, name: 'Morning ride' }], yesterday: 'Hard Strava ride', ctl: 80 } })
    const req = client.requests[0]
    expect(req).toMatchObject({ model: 'claude-opus-5-5', thinking: { type: 'adaptive' }, output_config: { effort: 'low' } })
    expect(req.cache_control).toBeUndefined() // one call, nothing to read back
    const sent = JSON.parse(req.messages[0].content)
    expect(Object.keys(sent)).toEqual(['call', 'body', 'planned', 'window', 'race', 'coach'])
    const text = JSON.stringify(req)
    for (const word of ['strava', 'Morning ride', 'Hard Strava', '"ctl"']) expect(text).not.toContain(word)
  })

  it("keeps the rules wording when Claude's reply can't be read", async () => {
    client = fakeClient([reply('Sorry, no.'), reply(JSON.stringify(STORY), 'max_tokens')])
    await restart()
    expect((await ask()).status).toBe(502)
    expect((await ask()).status).toBe(502)
    expect(tables.schedule_days[0].ai_story).toBeNull()
    expect(tables.coach_usage).toHaveLength(2) // still counted
  })
})

describe('coachStory helpers', () => {
  it('cleanFacts keeps known fields only, trimmed and bounded', () => {
    const f = cleanFacts({ call: ` ${'x'.repeat(300)} `, body: ['a', '', 'b', 'c', 'd', 'e'], planned: { name: 'SS', minutes: 99999, tss: 50 }, race: { name: 'R', days: 40 }, extra: 1 })
    expect(f.call).toHaveLength(200)
    expect(f.body).toEqual(['a', 'b', 'c'])
    expect(f.planned).toEqual({ name: 'SS', minutes: null, tss: 50 })
    expect(f.race).toEqual({ name: 'R', days: null })
    expect(f).not.toHaveProperty('extra')
    expect(cleanFacts({})).toBeNull()
  })
  it('parseStory reads JSON, fenced or not', () => {
    expect(parseStory('```json\n{"today":"A","take":"B","why":null}\n```')).toEqual({ today: 'A', take: 'B', why: null })
    expect(parseStory('Here: {"today":"A"}')).toEqual({ today: 'A', take: null, why: null })
    expect(parseStory('{"take":"B"}')).toBeNull()
    expect(parseStory('nope')).toBeNull()
  })
  it('nearToday allows a day either side only', () => {
    const now = new Date('2026-12-11T15:00:00Z')
    expect(nearToday('2026-12-11', now)).toBe(true)
    expect(nearToday('2026-12-12', now)).toBe(true)
    expect(nearToday('2026-12-10', now)).toBe(true)
    expect(nearToday('2026-12-14', now)).toBe(false)
    expect(nearToday('nope', now)).toBe(false)
  })
})
