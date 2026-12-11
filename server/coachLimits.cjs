'use strict'

// The AI coach's off switch and spending guards (CIQ-70). The coach runs only when the server
// has ANTHROPIC_API_KEY *and* the owner turned it on (app_settings.coach_enabled). Before every
// call to Claude it checks the rider's requests today against coach_daily_cap and everyone's
// spend this month against coach_monthly_limit_usd; a limit of 0 means no spending at all.
// Every call is written to coach_usage with its tokens and cost, which is what the checks read.

const COACH_OFF = 'Coach is off'
const DEFAULT_MODEL = 'claude-opus-5-5'

// US$ per million tokens: input, output, cache reads, 5-minute cache writes. A model missing
// here is refused, so the spend can always be counted.
const PRICES = {
  'claude-opus-5-5':   { input: 4,   output: 20,  cacheRead: 0.2,  cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2,   output: 10,  cacheRead: 0.1,  cacheWrite: 2.5 },
  'claude-haiku-5-5':  { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
}

const DEFAULTS = { enabled: false, dailyCap: 20, monthlyLimitUsd: 0 }

// Cost of one response's usage, in US$ (to 6 decimals).
function costUsd(model, usage = {}) {
  const p = PRICES[model]
  if (!p) throw new Error(`No price for model ${model}`)
  const dollars = ((usage.input_tokens ?? 0) * p.input + (usage.output_tokens ?? 0) * p.output +
    (usage.cache_read_input_tokens ?? 0) * p.cacheRead + (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite) / 1e6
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
async function coachGate({ db, apiKey, model = DEFAULT_MODEL, userId, now = new Date() }) {
  if (!apiKey || !db) return { on: false, reason: 'off' }
  const settings = await loadCoachSettings(db)
  if (!settings.enabled) return { on: false, reason: 'off', settings }
  if (!PRICES[model]) return { on: false, reason: 'model', settings }
  const { day, month } = periodStarts(now)
  const [today, thisMonth] = await Promise.all([
    db.from('coach_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', day),
    db.from('coach_usage').select('cost_usd').gte('created_at', month),
  ])
  if (today.error || thisMonth.error) throw new Error(`Couldn't read coach usage (${(today.error || thisMonth.error).message})`)
  if ((today.count ?? 0) >= settings.dailyCap) return { on: false, reason: 'daily', settings }
  const spent = (thisMonth.data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0)
  if (spent >= settings.monthlyLimitUsd) return { on: false, reason: 'monthly', settings }
  return { on: true, reason: null, model, settings }
}

async function recordUsage(db, { userId, model, usage, lookups }) {
  const { error } = await db.from('coach_usage').insert({
    user_id: userId,
    model,
    input_tokens: usage.input_tokens ?? 0,
    output_tokens: usage.output_tokens ?? 0,
    cache_read_tokens: usage.cache_read_input_tokens ?? 0,
    cache_write_tokens: usage.cache_creation_input_tokens ?? 0,
    cost_usd: costUsd(model, usage),
    lookups,
  })
  if (error) throw new Error(`Couldn't record coach usage (${error.message})`)
}

module.exports = { COACH_OFF, DEFAULT_MODEL, PRICES, costUsd, loadCoachSettings, saveCoachSettings, periodStarts, coachGate, recordUsage }
