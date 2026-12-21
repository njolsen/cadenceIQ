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
// What coach_usage.tier can hold (CIQ-160; null on rows from before it).
const USAGE_TIERS = ['free', 'base', 'peak']

// Peak's stronger models (CIQ-160, the owner's 2026-12-19 decision: 'stronger model, small model
// first'): the chat's bigger model, the weekly review and plans run on Opus for Peak riders. The
// chat still starts on CHAT_FIRST_MODEL, and the morning's wording stays on Haiku for everyone.
// Free and Base use JOBS. Each has its own setting, like JOBS.
const TIER_JOBS = {
  peak: {
    chat:   { env: 'PEAK_CHAT_MODEL',   model: 'claude-opus-5-5' },
    review: { env: 'PEAK_REVIEW_MODEL', model: 'claude-opus-5-5' },
    plan:   { env: 'PEAK_PLAN_MODEL',   model: 'claude-opus-5-5' },
  },
}

// A job's model: its setting, else the default; for a tier with its own model (Peak), that one.
function jobModel(job, env = process.env, tier = null) {
  const t = tier ? TIER_JOBS[tier]?.[job] : null
  if (t) return env[t.env] || t.model
  return env[JOBS[job].env] || JOBS[job].model
}

// What each tier's allowance counts (CIQ-160): the jobs that use it up and how long it lasts.
// The numbers are limitFor(tier, feature) in src/lib/tiers.js (FEATURES), never typed here.
//   coachChat: questions a month (calendar month, UTC)
//   aiPlans:   plans a season (since the rider's current season started, at most a year back;
//              no season: the last year)
// A call that wrote nothing (no output tokens: it failed before Claude answered) isn't counted.
// The morning's wording and the weekly review have no allowance: one a day, one a week.
const ALLOWANCES = {
  coachChat: { jobs: ['chat'], period: 'month' },
  aiPlans: { jobs: ['plan_read', 'plan_build'], period: 'season' },
}
const tiersLib = () => import('../src/lib/tiers.js')
const YEAR_MS = 365 * 86400000

// When the allowance's period started and when it comes back: { since, resets } (ISO; resets
// null for a season, which ends when the rider starts the next one).
async function allowancePeriod(db, userId, period, now = new Date()) {
  if (period === 'month') {
    const since = periodStarts(now).month
    const resets = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString()
    return { since, resets }
  }
  const today = now.toISOString().slice(0, 10)
  const { data, error } = await db.from('seasons').select('start_date').eq('user_id', userId)
    .lte('start_date', today).order('start_date', { ascending: false }).limit(1)
  if (error) throw new Error(`Couldn't read the season (${error.message})`)
  const yearAgo = new Date(now.getTime() - YEAR_MS).toISOString()
  const start = data?.[0]?.start_date ? new Date(`${data[0].start_date}T00:00:00Z`).toISOString() : null
  return { since: start && start > yearAgo ? start : yearAgo, resets: null }
}

// A rider's allowance for a feature on their tier → { feature, per, limit, used, left, since,
// resets }; limit / left null = no limit (nothing is read then); 0 = not on this tier.
async function allowanceLeft({ db, userId, tier, feature, now = new Date() }) {
  const a = ALLOWANCES[feature]
  if (!a) throw new Error(`No allowance for ${feature}`)
  const { limitFor, featureOf } = await tiersLib()
  const limit = limitFor(tier, feature)
  const per = featureOf(feature)?.per ?? null
  if (limit === null) return { feature, per, limit: null, used: null, left: null, since: null, resets: null }
  if (limit === 0) return { feature, per, limit: 0, used: 0, left: 0, since: null, resets: null }
  const { since, resets } = await allowancePeriod(db, userId, a.period, now)
  const { data, error } = await db.from('coach_usage').select('job, output_tokens, batch')
    .eq('user_id', userId).in('job', a.jobs).gte('created_at', since)
  if (error) throw new Error(`Couldn't read coach usage (${error.message})`)
  const used = (data ?? []).filter(r => r.batch !== true && (r.output_tokens ?? 0) > 0).length
  return { feature, per, limit, used, left: Math.max(0, limit - used), since, resets }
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

// Whether the coach may be called: { on, reason, model, settings, allowance }. reason: off |
// model | daily | allowance | monthly. Reads no usage while the coach is off.
// models: any other models the job may use (the chat's first model); each needs a price.
// tier + feature (CIQ-160): also check the rider's allowance for it (allowanceLeft()); the
// result carries it either way, so the rider can be told what's left.
async function coachGate({ db, apiKey, model, models = [], userId, tier = null, feature = null, now = new Date() }) {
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
  const allowance = feature ? await allowanceLeft({ db, userId, tier, feature, now }) : null
  if ((today.data ?? []).filter(r => r.batch !== true).length >= settings.dailyCap) return { on: false, reason: 'daily', settings, allowance }
  if (allowance && allowance.limit !== null && allowance.left <= 0) return { on: false, reason: 'allowance', settings, allowance }
  const spent = (thisMonth.data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0)
  if (spent >= settings.monthlyLimitUsd) return { on: false, reason: 'monthly', settings, allowance }
  return { on: true, reason: null, model, settings, allowance }
}

// One row per request (a chat question is one row however many model calls it took, so the
// daily cap counts questions). job: one of USAGE_JOBS. Cache reads and writes are kept apart so
// the owner can see the cache working (Settings → Beta testers → AI spend by job).
// parts: [{ model, usage }] when more than one model worked on it (CIQ-153): tokens and cost
// are added up, and `model` is the one that wrote the answer. handover: one of HANDOVER_REASONS.
// batch: an overnight review through the Batch API (CIQ-154), at its price.
// tier: the rider's tier when they asked (CIQ-160), so the owner sees spend per tier.
async function recordUsage(db, { userId, job, model, usage = {}, parts, handover = null, lookups, batch = false, tier = null }) {
  if (!USAGE_JOBS.includes(job)) throw new Error(`Unknown AI job ${job}`)
  if (tier !== null && !USAGE_TIERS.includes(tier)) throw new Error(`Unknown tier ${tier}`)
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
    tier,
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

// This month's rows → spend per tier: { free | base | peak | unknown: { calls, costUsd, riders } }.
// unknown = rows from before CIQ-160. riders: how many riders the calls came from.
function spendByTier(rows = []) {
  const out = Object.fromEntries([...USAGE_TIERS, 'unknown'].map(t => [t, { calls: 0, costUsd: 0, riders: new Set() }]))
  for (const r of rows) {
    const t = out[USAGE_TIERS.includes(r.tier) ? r.tier : 'unknown']
    t.calls += 1
    t.costUsd += Number(r.cost_usd) || 0
    if (r.user_id) t.riders.add(r.user_id)
  }
  return Object.fromEntries(Object.entries(out).map(([k, t]) => [k, { calls: t.calls, costUsd: Math.round(t.costUsd * 1e4) / 1e4, riders: t.riders.size }]))
}

module.exports = { COACH_OFF, JOBS, TIER_JOBS, ALLOWANCES, USAGE_TIERS, allowanceLeft, allowancePeriod, spendByTier, USAGE_JOBS, HANDOVER_REASONS, jobModel, spendByJob, PRICES, BATCH_SHARE, costUsd, loadCoachSettings, saveCoachSettings, periodStarts, coachGate, recordUsage }
