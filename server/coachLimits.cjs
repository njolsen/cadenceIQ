'use strict'

// The AI coach's off switch and spending guards (CIQ-70). The coach runs only when the server
// has ANTHROPIC_API_KEY *and* the owner turned it on (app_settings.coach_enabled). Before every
// call to Claude it checks the rider's requests today against coach_daily_cap and everyone's
// spend this month against coach_monthly_limit_usd; a limit of 0 means no spending at all.
// Every call is written to coach_usage with its tokens and cost, which is what the checks read.

const COACH_OFF = 'Coach is off'

// The right model for each AI job (CIQ-151): each has its own setting, a default, and an effort
// chosen on purpose. Short wording on a cheap fast model; chat on Sonnet at low effort (the tool
// loop does the reading, the answer is short); reviews and plans need more thought, so medium.
//   story:  the Overview's 'So today' and Coach's take (coachStory.cjs)
//   chat:   the coach chat's tool loop (coach.cjs)
//   review: the weekly review (coachReview.cjs)
//   plan:   reading a plan file / building a plan (planAi.cjs); its rows are plan_read / plan_build
const JOBS = {
  story:  { env: 'STORY_MODEL',  model: 'claude-haiku-5-5',  effort: 'low' },
  chat:   { env: 'CHAT_MODEL',   model: 'claude-sonnet-5-5', effort: 'low' },
  // CIQ-153: every chat question starts here and is handed over to CHAT_MODEL when it needs it.
  chat_first: { env: 'CHAT_FIRST_MODEL', model: 'claude-haiku-5-5', effort: 'low' },
  review: { env: 'REVIEW_MODEL', model: 'claude-sonnet-5-5', effort: 'medium' },
  plan:   { env: 'PLAN_MODEL',   model: 'claude-sonnet-5-5', effort: 'medium' },
}
// What coach_usage.job can hold (a plan is recorded by what it did; chat_first's calls are
// part of the chat question they started).
const USAGE_JOBS = ['chat', 'story', 'review', 'plan_read', 'plan_build']
// Why a chat question went to the bigger model (coach_usage.handover; null = the small one answered):
//   asked: the small model called hand_over; long: a lookup over LONG_LOOKUP_DAYS, or the
//   question names a long stretch; plan: a change to the plan; race: a race strategy.
const HANDOVER_REASONS = ['asked', 'long', 'plan', 'race']

// A job's model: its setting, else the default.
function jobModel(job, env = process.env) {
  return env[JOBS[job].env] || JOBS[job].model
}

// US$ per million tokens: input, output, cache reads, 5-minute cache writes. A model missing
// here is refused, so the spend can always be counted.
const PRICES = {
  'claude-opus-5-5':   { input: 4,   output: 20,  cacheRead: 0.2,  cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2,   output: 10,  cacheRead: 0.1,  cacheWrite: 2.5 },
  'claude-haiku-5-5':  { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
}

const DEFAULTS = { enabled: false, dailyCap: 20, monthlyLimitUsd: 0 }

// The Batch API's discount on every token, cache reads and writes included (CIQ-154).
const BATCH_SHARE = 0.5

// Cost of one response's usage, in US$ (to 6 decimals). batch: sent through the Batch API.
function costUsd(model, usage = {}, { batch = false } = {}) {
  const p = PRICES[model]
  if (!p) throw new Error(`No price for model ${model}`)
  const dollars = ((usage.input_tokens ?? 0) * p.input + (usage.output_tokens ?? 0) * p.output +
    (usage.cache_read_input_tokens ?? 0) * p.cacheRead + (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite) / 1e6 * (batch ? BATCH_SHARE : 1)
  return Math.round(dollars * 1e6) / 1e6
}

async function loadCoachSettings(db) {
  const { data, error } = await db.from('app_settings').select('coach_enabled, coach_daily_cap, coach_monthly_limit_usd').maybeSingle()
  if (error) throw new Error(`Couldn't read the coach setting (${error.message})`)
  if (!data) return { ...DEFAULTS }
  return { enabled: data.coach_enabled === true, dailyCap: data.coach_daily_cap, monthlyLimitUsd: Number(data.coach_monthly_limit_usd) }
}

async function saveCoachSettings(db, { enabled, dailyCap, monthlyLimitUsd }) {
  const { error } = await db.from('app_settings').upsert({
    id: true, coach_enabled: enabled, coach_daily_cap: dailyCap, coach_monthly_limit_usd: monthlyLimitUsd, updated_at: new Date().toISOString(),
  })
  if (error) throw new Error(`Couldn't save the coach setting (${error.message})`)
}

// UTC midnight today and the 1st of this month, as ISO instants.
function periodStarts(now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  return { day: day.toISOString(), month: month.toISOString() }
}

// Whether the coach may be called: { on, reason, model, settings }. reason: off | model |
// daily | monthly. Reads no usage while the coach is off.
// models: any other models the job may use (the chat's first model); each needs a price.
async function coachGate({ db, apiKey, model, models = [], userId, now = new Date() }) {
  if (!apiKey || !db) return { on: false, reason: 'off' }
  const settings = await loadCoachSettings(db)
  if (!settings.enabled) return { on: false, reason: 'off', settings }
  if (![model, ...models].every(m => PRICES[m])) return { on: false, reason: 'model', settings }
  const { day, month } = periodStarts(now)
  const [today, thisMonth] = await Promise.all([
    // Overnight reviews (batch rows) aren't the rider's questions, so they don't count today.
    db.from('coach_usage').select('batch').eq('user_id', userId).gte('created_at', day),
    db.from('coach_usage').select('cost_usd').gte('created_at', month),
  ])
  if (today.error || thisMonth.error) throw new Error(`Couldn't read coach usage (${(today.error || thisMonth.error).message})`)
  if ((today.data ?? []).filter(r => r.batch !== true).length >= settings.dailyCap) return { on: false, reason: 'daily', settings }
  const spent = (thisMonth.data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0)
  if (spent >= settings.monthlyLimitUsd) return { on: false, reason: 'monthly', settings }
  return { on: true, reason: null, model, settings }
}

// One row per request (a chat question is one row however many model calls it took, so the
// daily cap counts questions). job: one of USAGE_JOBS. Cache reads and writes are kept apart so
// the owner can see the cache working (Settings → Beta testers → AI spend by job).
// parts: [{ model, usage }] when more than one model worked on it (CIQ-153): tokens and cost
// are added up, and `model` is the one that wrote the answer. handover: one of HANDOVER_REASONS.
// batch: an overnight review through the Batch API (CIQ-154), at its price.
async function recordUsage(db, { userId, job, model, usage = {}, parts, handover = null, lookups, batch = false }) {
  if (!USAGE_JOBS.includes(job)) throw new Error(`Unknown AI job ${job}`)
  if (handover !== null && !HANDOVER_REASONS.includes(handover)) throw new Error(`Unknown hand-over ${handover}`)
  const all = parts ?? [{ model, usage }]
  const sum = k => all.reduce((s, p) => s + (p.usage?.[k] ?? 0), 0)
  const cost = Math.round(all.reduce((s, p) => s + costUsd(p.model, p.usage ?? {}, { batch }), 0) * 1e6) / 1e6
  const { error } = await db.from('coach_usage').insert({
    user_id: userId,
    job,
    model,
    handover,
    input_tokens: sum('input_tokens'),
    output_tokens: sum('output_tokens'),
    cache_read_tokens: sum('cache_read_input_tokens'),
    cache_write_tokens: sum('cache_creation_input_tokens'),
    cost_usd: cost,
    lookups,
    batch,
  })
  if (error) throw new Error(`Couldn't record coach usage (${error.message})`)
}

// This month's rows → spend per job: { job: { calls, handedOver, costUsd, inputTokens, outputTokens,
// cacheReadTokens, cacheWriteTokens } }, every job present (zeros when unused).
function spendByJob(rows = []) {
  const out = Object.fromEntries(USAGE_JOBS.map(j => [j, { calls: 0, handedOver: 0, costUsd: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }]))
  for (const r of rows) {
    const t = out[r.job]
    if (!t) continue
    t.calls += 1
    if (r.handover) t.handedOver += 1
    t.costUsd += Number(r.cost_usd) || 0
    t.inputTokens += r.input_tokens ?? 0
    t.outputTokens += r.output_tokens ?? 0
    t.cacheReadTokens += r.cache_read_tokens ?? 0
    t.cacheWriteTokens += r.cache_write_tokens ?? 0
  }
  for (const t of Object.values(out)) t.costUsd = Math.round(t.costUsd * 1e4) / 1e4
  return out
}

module.exports = { COACH_OFF, JOBS, USAGE_JOBS, HANDOVER_REASONS, jobModel, spendByJob, PRICES, BATCH_SHARE, costUsd, loadCoachSettings, saveCoachSettings, periodStarts, coachGate, recordUsage }
