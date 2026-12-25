'use strict'

// The AI coach (CIQ-70), groundwork only: built and tested but off until the owner switches it
// on (CIQ-75, docs/deploy.md). Claude is called from here only, never from the browser, with
// ANTHROPIC_API_KEY (a server Secret, never a VITE_ variable). While the key is missing or
// app_settings.coach_enabled is false, every route answers "Coach is off" and nothing leaves
// the server: the Anthropic client isn't even created.
//
//   GET  /api/coach/status → { on, reason, message, tier, allowance, plans }
//        reason: off | model | daily | allowance | monthly; allowance: this month's questions
//        and plans: this season's AI plans, as allowanceLeft() gives them (CIQ-160)
//   POST /api/coach/ask { question } → { answer, lookups, seen, stopped }
//
// The chat (CIQ-72): each answered question and its answer are saved in coach_messages (the
// rider reads and clears their own through RLS; only the server writes), and the last few
// messages go back to Claude with the next question, so a follow-up has its context. seen:
// what the lookups read, in the rider's words ('rides 1–7 Dec'), shown under the answer.
//
// Claude answers with the lookups in coachData.cjs (the rider's own data, never Strava's);
// every asked question is written to coach_usage with its tokens and cost, which the daily
// cap and the monthly limit are checked against before the next one.
//
// Small model first (CIQ-153): each question starts on CHAT_FIRST_MODEL (Haiku 5.5) with one
// more tool, hand_over. The question goes to CHAT_MODEL, started afresh, when the small model
// calls it, when it asks for a lookup longer than LONG_LOOKUP_DAYS, or straight away when the
// question itself names a plan change, a race strategy or a long stretch (handoverRule()). The
// rider sees one answer; which model wrote it, and why it was handed over, is only in coach_usage.
//
// Never log questions, answers or lookup results: they hold the rider's health data.
// The saved conversation holds only what the rider typed and Claude's answers, which come
// from the lookups below (never Strava's data).

const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { COACH_OFF, JOBS, jobModel, coachGate, recordUsage, allowanceLeft } = require('./coachLimits.cjs')
const { tierOf } = require('./tierGate.cjs')
const { COACH_TOOLS, runLookup, lookupLabel } = require('./coachData.cjs')

const MAX_QUESTION = 2000
const MAX_TURNS = 6 // Claude's requests per question, lookups included
const MAX_TOKENS = 8000
const HISTORY = 6 // earlier messages sent with a question (3 questions and their answers)
const HISTORY_CHARS = 4000 // of each

const SYSTEM = `You are CadenceIQ's cycling coach, talking to one self-coached rider about their own training.
Answer from their data: use the lookups to read their rides, fitness / fatigue / form, recovery, readiness journal, training plan, races and profile before giving advice, and quote the numbers you used.
Start each conversation by reading get_memories (what the rider asked you to remember) and get_feedback (their thumbs up / down on your earlier words), and follow them. Never invent a number; when data is missing, say what is missing.
Rides that reached CadenceIQ only through Strava are not available to you, so ride totals and fitness can read lower than the app shows; say so when it matters.
Be brief and practical: a short answer first, then the reasons. Training load is TSS; fitness is CTL, fatigue ATL, form TSB. Use the rider's units (profile.units) for distance and weight.
You are not a doctor: for pain, illness or injury, tell them to see one.`

const LONG_LOOKUP_DAYS = 42 // a lookup longer than this goes to the bigger model

const HAND_OVER = {
  name: 'hand_over',
  description: 'Pass the question to the senior coach instead of answering it yourself. Use it when the question needs data from more than six weeks, a change to the training plan, a race strategy, or more careful reasoning than a short answer. The senior coach starts afresh, so don\'t answer first.',
  input_schema: { type: 'object', properties: { why: { type: 'string', enum: ['long', 'plan', 'race', 'hard'] } }, required: ['why'], additionalProperties: false },
}

const FIRST_NOTE = `\nYou answer everyday questions. Call hand_over instead of answering when a question needs data from more than six weeks, a change to the rider's training plan, a race strategy, or careful reasoning.`

// Questions that go straight to the bigger model: → 'plan' | 'race' | 'long' | null. Read
// only here, never logged or stored.
const PLAN_CHANGE = /\b(change|adjust|rework|redo|rebuild|restructure|rearrange|reschedule|move|swap|shift)\b[^.?!]{0,40}\b(plan|block|schedule|week|weeks|workouts?|sessions?)\b/i
const RACE_STRATEGY = /\b(race (strategy|plan|tactics)|strategy|tactics?|pacing plan|pace the race|how (should|do) i race)\b/i
const LONG_SPAN = /\b(this|last|past|whole) (season|year)\b|\b(months?|year over year)\b|\bsince (january|february|march|april|may|june|july|august|september|october|november|december)\b/i
function handoverRule(question) {
  const q = String(question)
  if (PLAN_CHANGE.test(q)) return 'plan'
  if (RACE_STRATEGY.test(q)) return 'race'
  if (LONG_SPAN.test(q)) return 'long'
  const weeks = q.match(/\b(\d+)\s*weeks?\b/i)
  if (weeks && Number(weeks[1]) * 7 > LONG_LOOKUP_DAYS) return 'long'
  return null
}

// Days a lookup's date range covers (lookups without dates: 0).
function lookupDays(input = {}) {
  if (!input.start) return 0
  const end = input.end ? Date.parse(input.end) : Date.now()
  return Math.round((end - Date.parse(input.start)) / 86400000) + 1
}

const REASON_TEXT = {
  off: COACH_OFF,
  model: 'Coach is off: the server is set to a model it has no price for',
  daily: "You've asked the coach as many times as you can today. Try again tomorrow",
  monthly: 'The coach has reached its spending limit for this month',
}

// At the rider's own allowance (CIQ-160): '… They come back on January 1'.
function allowanceText(a) {
  if (!a || a.limit === 0) return 'Questions for the coach are part of a paid plan'
  const back = a.resets ? ` They come back on ${new Date(a.resets).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}` : ''
  return `You've used your ${a.limit} question${a.limit === 1 ? '' : 's'} this month.${back}`
}
const reasonText = g => (g.reason === 'allowance' ? allowanceText(g.allowance) : REASON_TEXT[g.reason])
const LIMITED = ['daily', 'allowance', 'monthly']

const today = () => new Date().toISOString().slice(0, 10)

function addUsage(total, u = {}) {
  for (const k of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) total[k] = (total[k] ?? 0) + (u[k] ?? 0)
}

// Saved messages (oldest first) → Claude's turns: rider → user, coach → assistant, starting
// with a question and alternating, each cut to HISTORY_CHARS.
function historyTurns(rows = []) {
  const turns = []
  for (const r of rows) {
    const role = r.role === 'rider' ? 'user' : 'assistant'
    if (!turns.length && role !== 'user') continue
    if (turns.length && turns[turns.length - 1].role === role) turns.pop()
    turns.push({ role, content: String(r.body ?? '').slice(0, HISTORY_CHARS) })
  }
  if (turns.length && turns[turns.length - 1].role === 'user') turns.pop()
  return turns
}

// One question → { answer, lookups, seen, stopped }. stopped: end_turn | refusal | max_tokens | turns.
// Tokens and lookups are added to `usage` and `lookups` as they happen, so a question that
// fails half-way still counts what it spent. The tools and system prompt are cached (the marker
// on the system block), and the top-level cache_control moves a second marker to the end of the
// conversation on each turn, so the loop's follow-up requests read the earlier turns back too.
// Effort: JOBS.chat (low: the lookups do the reading, answers are short).
// history: historyTurns() of the conversation so far.
// first: the small model's pass (CIQ-153): hand_over is offered, and it stops with
// { handover } instead of answering when it calls it or asks for a long lookup.
async function askClaude({ client, model, question, ctx, history = [], usage = {}, lookups = [], first = false }) {
  const messages = [...history, { role: 'user', content: `Today is ${ctx.today}.\n\n${question}` }]
  const seen = []
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await client.messages.create({
      model,
      max_tokens: MAX_TOKENS,
      thinking: { type: 'adaptive' },
      output_config: { effort: (first ? JOBS.chat_first : JOBS.chat).effort },
      cache_control: { type: 'ephemeral' },
      system: [{ type: 'text', text: first ? SYSTEM + FIRST_NOTE : SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: first ? [...COACH_TOOLS, HAND_OVER] : COACH_TOOLS,
      messages,
    })
    addUsage(usage, res.usage)
    const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
    if (res.stop_reason === 'refusal') return { answer: "The coach can't help with that one.", lookups, seen, stopped: 'refusal' }
    if (res.stop_reason === 'max_tokens') return { answer: text || "The coach's answer was too long. Try a narrower question.", lookups, seen, stopped: 'max_tokens' }
    if (res.stop_reason !== 'tool_use') return { answer: text, lookups, seen, stopped: 'end_turn' }

    if (first) {
      const asked = res.content.filter(b => b.type === 'tool_use')
      if (asked.some(b => b.name === HAND_OVER.name)) return { handover: 'asked' }
      if (asked.some(b => lookupDays(b.input) > LONG_LOOKUP_DAYS)) return { handover: 'long' }
    }
    messages.push({ role: 'assistant', content: res.content })
    const results = []
    for (const block of res.content.filter(b => b.type === 'tool_use')) {
      lookups.push(block.name)
      const label = lookupLabel(block.name, block.input, ctx.today)
      if (label && !seen.includes(label)) seen.push(label)
      const { content, isError } = await runLookup(ctx, block.name, block.input)
      results.push({ type: 'tool_result', tool_use_id: block.id, content, ...(isError ? { is_error: true } : {}) })
    }
    messages.push({ role: 'user', content: results })
  }
  return { answer: 'The coach needed too many lookups for that one. Try a narrower question.', lookups, seen, stopped: 'turns' }
}

// A question, small model first: → the answer as askClaude() gives it, plus { model, handover }
// (the model that wrote it; why it was handed over, or null). parts gets { model, usage } for
// each model that worked on it (the bigger model's with its handover), before each call, so a
// failure still counts what it spent and why.
// With the same model for both, there's one pass.
async function answerQuestion({ client, model, firstModel, question, ctx, history, parts, lookups }) {
  let handover = firstModel === model ? null : handoverRule(question)
  if (firstModel !== model && !handover) {
    const usage = {}
    parts.push({ model: firstModel, usage })
    const result = await askClaude({ client, model: firstModel, question, ctx, history, usage, lookups, first: true })
    if (!result.handover) return { ...result, model: firstModel, handover: null }
    handover = result.handover
  }
  const usage = {}
  parts.push({ model, usage, handover })
  const result = await askClaude({ client, model, question, ctx, history, usage, lookups })
  return { ...result, model, handover }
}

// getDb: the service-key client; apiKey: ANTHROPIC_API_KEY; makeClient(apiKey) for tests.
// model: the bigger model for every tier (tests); unset, each tier's (jobModel('chat', env,
// tier): CHAT_MODEL, Peak's PEAK_CHAT_MODEL, CIQ-160). firstModel: CHAT_FIRST_MODEL (CIQ-153).
function coachRouter({
  getDb = getAdmin,
  apiKey = process.env.ANTHROPIC_API_KEY,
  model = null,
  firstModel = jobModel('chat_first'),
  makeClient = key => { const Anthropic = require('@anthropic-ai/sdk'); return new Anthropic({ apiKey: key }) },
} = {}) {
  const router = express.Router()
  let client = null

  const modelFor = tier => model ?? jobModel('chat', process.env, tier)
  const gate = (req, tier) => coachGate({ db: getDb(), apiKey, model: modelFor(tier), models: [firstModel], userId: req.userId, tier, feature: 'coachChat' })

  // Also what's left of the rider's allowances, coach on or off (CIQ-160: the coach panel and
  // Settings show it). Counts only, never what was asked.
  router.get('/status', async (req, res) => {
    if (!req.userId) return res.json({ on: false, reason: 'off', message: COACH_OFF, tier: null, allowance: null, plans: null })
    try {
      const db = getDb()
      const tier = await tierOf(req, db)
      const g = await gate(req, tier)
      const allowance = g.allowance ?? (db ? await allowanceLeft({ db, userId: req.userId, tier, feature: 'coachChat' }) : null)
      const plans = db ? await allowanceLeft({ db, userId: req.userId, tier, feature: 'aiPlans' }) : null
      res.json({ on: g.on, reason: g.reason, message: g.on ? null : reasonText(g), tier, allowance, plans })
    } catch (err) {
      console.error('Coach status failed:', err.message)
      res.json({ on: false, reason: 'off', message: COACH_OFF, tier: null, allowance: null, plans: null })
    }
  })

  router.post('/ask', async (req, res) => {
    if (!req.userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
    const question = String(req.body?.question ?? '').trim()
    if (!apiKey) return res.status(503).json({ error: COACH_OFF, off: true }) // off: nothing is read
    let g, tier
    try {
      tier = await tierOf(req, getDb())
      g = await gate(req, tier)
    } catch (err) {
      console.error('Coach check failed:', err.message)
      return res.status(503).json({ error: COACH_OFF, off: true })
    }
    if (!g.on) return res.status(LIMITED.includes(g.reason) ? 429 : 503).json({ error: reasonText(g), off: true, reason: g.reason, allowance: g.allowance ?? null })
    if (!question) return res.status(400).json({ error: 'Ask the coach a question' })
    if (question.length > MAX_QUESTION) return res.status(400).json({ error: `Keep the question under ${MAX_QUESTION} characters` })

    const db = getDb()
    client ??= makeClient(apiKey)
    const parts = []
    const lookups = []
    let result = null
    try {
      const { data: earlier, error } = await db.from('coach_messages').select('role, body')
        .eq('user_id', req.userId).order('id', { ascending: false }).limit(HISTORY)
      if (error) throw new Error('Could not read the conversation')
      const history = historyTurns([...earlier].reverse())
      result = await answerQuestion({ client, model: modelFor(tier), firstModel, question, ctx: { db, userId: req.userId, today: today(), noAiRides: tier === 'free' ? ['cadenceiq'] : [] }, history, parts, lookups })
    } catch (err) {
      console.error('Coach failed:', err.status ?? '', err.name)
    }
    // Every asked question counts towards the daily cap, and its tokens towards the month's spend.
    try {
      // One row per question, both models' tokens and cost added up; model = the one that answered.
      const last = parts.at(-1) ?? { model: modelFor(tier) }
      await recordUsage(db, { userId: req.userId, job: 'chat', model: last.model, parts, handover: last.handover ?? null, lookups, tier })
    } catch (err) {
      console.error('Coach usage not saved:', err.message)
    }
    if (!result) return res.status(502).json({ error: "The coach couldn't answer just now. Try again in a minute" })
    // The conversation: the question, then the answer (ids keep the order).
    const { data: saved, error: saveError } = await db.from('coach_messages').insert([
      { user_id: req.userId, role: 'rider', body: question },
      { user_id: req.userId, role: 'coach', body: result.answer.slice(0, 20000), seen: result.seen, stopped: result.stopped },
    ]).select('id, role')
    if (saveError) console.error('Coach conversation not saved:', saveError.message)
    // ids: the saved question's and answer's, for thumbs up / down on the answer (CIQ-73).
    const ids = saveError ? null : { question: saved.find(m => m.role === 'rider')?.id ?? null, answer: saved.find(m => m.role === 'coach')?.id ?? null }
    // What's left after this question (CIQ-160): the panel updates without asking again.
    const allowance = g.allowance?.limit != null ? { ...g.allowance, used: g.allowance.used + 1, left: Math.max(0, g.allowance.left - 1) } : g.allowance ?? null
    res.json({ answer: result.answer, lookups: result.lookups, seen: result.seen, stopped: result.stopped, saved: !saveError, ids, allowance })
  })

  return router
}

module.exports = { coachRouter, allowanceText, askClaude, answerQuestion, handoverRule, historyTurns, SYSTEM, HAND_OVER, LONG_LOOKUP_DAYS }
