'use strict'

// The AI coach (CIQ-70), groundwork only: built and tested but off until the owner switches it
// on (CIQ-75, docs/deploy.md). Claude is called from here only, never from the browser, with
// ANTHROPIC_API_KEY (a server Secret, never a VITE_ variable). While the key is missing or
// app_settings.coach_enabled is false, every route answers "Coach is off" and nothing leaves
// the server: the Anthropic client isn't even created.
//
//   GET  /api/coach/status → { on, reason, message }   reason: off | model | daily | monthly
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
// Never log questions, answers or lookup results: they hold the rider's health data.
// The saved conversation holds only what the rider typed and Claude's answers, which come
// from the lookups below (never Strava's data).

const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { COACH_OFF, JOBS, jobModel, coachGate, recordUsage } = require('./coachLimits.cjs')
const { COACH_TOOLS, runLookup, lookupLabel } = require('./coachData.cjs')

const MAX_QUESTION = 2000
const MAX_TURNS = 6 // Claude's requests per question, lookups included
const MAX_TOKENS = 8000
const HISTORY = 6 // earlier messages sent with a question (3 questions and their answers)
const HISTORY_CHARS = 4000 // of each

const SYSTEM = `You are CadenceIQ's cycling coach, talking to one self-coached rider about their own training.
Answer from their data: use the lookups to read their rides, fitness / fatigue / form, recovery, readiness journal, races and profile before giving advice, and quote the numbers you used.
Start each conversation by reading get_memories (what the rider asked you to remember) and get_feedback (their thumbs up / down on your earlier words), and follow them. Never invent a number; when data is missing, say what is missing.
Rides that reached CadenceIQ only through Strava are not available to you, so ride totals and fitness can read lower than the app shows; say so when it matters.
Be brief and practical: a short answer first, then the reasons. Training load is TSS; fitness is CTL, fatigue ATL, form TSB. Use the rider's units (profile.units) for distance and weight.
You are not a doctor: for pain, illness or injury, tell them to see one.`

const REASON_TEXT = {
  off: COACH_OFF,
  model: 'Coach is off: the server is set to a model it has no price for',
  daily: "You've asked the coach as many times as you can today. Try again tomorrow",
  monthly: 'The coach has reached its spending limit for this month',
}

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
async function askClaude({ client, model, question, ctx, history = [], usage = {}, lookups = [] }) {
  const messages = [...history, { role: 'user', content: `Today is ${ctx.today}.\n\n${question}` }]
  const seen = []
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await client.messages.create({
      model,
      max_tokens: MAX_TOKENS,
      thinking: { type: 'adaptive' },
      output_config: { effort: JOBS.chat.effort },
      cache_control: { type: 'ephemeral' },
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: COACH_TOOLS,
      messages,
    })
    addUsage(usage, res.usage)
    const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
    if (res.stop_reason === 'refusal') return { answer: "The coach can't help with that one.", lookups, seen, stopped: 'refusal' }
    if (res.stop_reason === 'max_tokens') return { answer: text || "The coach's answer was too long. Try a narrower question.", lookups, seen, stopped: 'max_tokens' }
    if (res.stop_reason !== 'tool_use') return { answer: text, lookups, seen, stopped: 'end_turn' }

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

// getDb: the service-key client; apiKey: ANTHROPIC_API_KEY; makeClient(apiKey) for tests.
function coachRouter({
  getDb = getAdmin,
  apiKey = process.env.ANTHROPIC_API_KEY,
  model = jobModel('chat'),
  makeClient = key => { const Anthropic = require('@anthropic-ai/sdk'); return new Anthropic({ apiKey: key }) },
} = {}) {
  const router = express.Router()
  let client = null

  const gate = req => coachGate({ db: getDb(), apiKey, model, userId: req.userId })

  router.get('/status', async (req, res) => {
    try {
      const g = req.userId ? await gate(req) : { on: false, reason: 'off' }
      res.json({ on: g.on, reason: g.reason, message: g.on ? null : REASON_TEXT[g.reason] })
    } catch (err) {
      console.error('Coach status failed:', err.message)
      res.json({ on: false, reason: 'off', message: COACH_OFF })
    }
  })

  router.post('/ask', async (req, res) => {
    if (!req.userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
    const question = String(req.body?.question ?? '').trim()
    let g
    try {
      g = await gate(req)
    } catch (err) {
      console.error('Coach check failed:', err.message)
      return res.status(503).json({ error: COACH_OFF, off: true })
    }
    if (!g.on) return res.status(g.reason === 'daily' || g.reason === 'monthly' ? 429 : 503).json({ error: REASON_TEXT[g.reason], off: true, reason: g.reason })
    if (!question) return res.status(400).json({ error: 'Ask the coach a question' })
    if (question.length > MAX_QUESTION) return res.status(400).json({ error: `Keep the question under ${MAX_QUESTION} characters` })

    const db = getDb()
    client ??= makeClient(apiKey)
    const usage = {}
    const lookups = []
    let result = null
    try {
      const { data: earlier, error } = await db.from('coach_messages').select('role, body')
        .eq('user_id', req.userId).order('id', { ascending: false }).limit(HISTORY)
      if (error) throw new Error('Could not read the conversation')
      const history = historyTurns([...earlier].reverse())
      result = await askClaude({ client, model, question, ctx: { db, userId: req.userId, today: today() }, history, usage, lookups })
    } catch (err) {
      console.error('Coach failed:', err.status ?? '', err.name)
    }
    // Every asked question counts towards the daily cap, and its tokens towards the month's spend.
    try {
      await recordUsage(db, { userId: req.userId, job: 'chat', model, usage, lookups })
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
    res.json({ answer: result.answer, lookups: result.lookups, seen: result.seen, stopped: result.stopped, saved: !saveError, ids })
  })

  return router
}

module.exports = { coachRouter, askClaude, historyTurns, SYSTEM }
