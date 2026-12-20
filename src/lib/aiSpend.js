// AI spend by job (CIQ-151): the rows of Settings → Admin → Beta testers → AI spend this month, from
// GET /api/admin/coach. Pure, so it's tested without the card.

export const JOB_LABELS = {
  story: 'Daily wording',
  chat: 'Coach chat',
  review: 'Weekly review',
  plan_read: 'Plan reading',
  plan_build: 'Plan building',
}

// The two plan rows share the plan job's model and effort.
const MODEL_JOB = { plan_read: 'plan', plan_build: 'plan' }

const MODEL_NAMES = { 'claude-opus-5-5': 'Opus 5.5', 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-haiku-5-5': 'Haiku 5.5' }
export const modelName = id => MODEL_NAMES[id] ?? id

export function dollars(usd) {
  const n = Number(usd) || 0
  if (n === 0) return '$0'
  if (n < 0.01) return '<$0.01'
  return `$${n.toFixed(2)}`
}

// Share of the prompt read from the cache (cache reads ÷ every input token), 0–100, or null
// when nothing was sent.
export function cacheShare({ inputTokens = 0, cacheReadTokens = 0, cacheWriteTokens = 0 } = {}) {
  const all = inputTokens + cacheReadTokens + cacheWriteTokens
  return all ? Math.round(cacheReadTokens / all * 100) : null
}

// The chat's model(s): 'Haiku 5.5 → Sonnet 5.5' while it starts small (CIQ-153).
function chatModels(models) {
  const first = models.chat_first?.model, chat = models.chat?.model
  if (!chat) return '—'
  return first && first !== chat ? `${modelName(first)} → ${modelName(chat)}` : modelName(chat)
}

// { enabled, models, byJob } → [{ job, label, model, effort, calls, cost, cache }]
export function spendRows({ models = {}, byJob = {} } = {}) {
  return Object.keys(JOB_LABELS).map(job => {
    const m = models[MODEL_JOB[job] ?? job] ?? {}
    const t = byJob[job] ?? {}
    return {
      job, label: JOB_LABELS[job], model: job === 'chat' ? chatModels(models) : m.model ? modelName(m.model) : '—', effort: m.effort ?? '—',
      calls: t.calls ?? 0, cost: dollars(t.costUsd), cache: cacheShare(t),
    }
  })
}

// The chat's hand-overs this month (CIQ-153): 'Handed over 3 of 12 questions (25%) · $0.03 a
// question', or null before any question.
export function handoverLine(byJob = {}) {
  const t = byJob.chat
  if (!t?.calls) return null
  const share = Math.round((t.handedOver ?? 0) / t.calls * 100)
  return `Handed over ${t.handedOver ?? 0} of ${t.calls} question${t.calls === 1 ? '' : 's'} (${share}%) · ${dollars(t.costUsd / t.calls)} a question`
}

// Spend per tier this month (CIQ-160), from GET /api/admin/coach's byTier: [{ tier, label, calls,
// riders, cost, perRider }], Free → Peak, then rows from before tiers were recorded (only if any).
const TIER_LABELS = { free: 'Free', base: 'Base', peak: 'Peak', unknown: 'Before tiers' }
export function tierRows(byTier = {}) {
  return Object.keys(TIER_LABELS)
    .filter(t => t !== 'unknown' || (byTier.unknown?.calls ?? 0) > 0)
    .map(t => {
      const x = byTier[t] ?? {}
      const riders = x.riders ?? 0
      return { tier: t, label: TIER_LABELS[t], calls: x.calls ?? 0, riders, cost: dollars(x.costUsd), perRider: riders ? dollars(x.costUsd / riders) : '—' }
    })
}

// Peak's own models (CIQ-160): 'Peak: coach chat, weekly review and plans on Opus 5.5', or null.
const PEAK_JOB_WORDS = { chat: 'coach chat', review: 'weekly review', plan: 'plans' }
export function peakModelsLine(peakModels = {}) {
  const jobs = Object.keys(PEAK_JOB_WORDS).filter(j => peakModels[j])
  if (!jobs.length) return null
  const byModel = {}
  for (const j of jobs) (byModel[peakModels[j]] ??= []).push(PEAK_JOB_WORDS[j])
  const list = words => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0])
  return `Peak: ${Object.entries(byModel).map(([m, w]) => `${list(w)} on ${modelName(m)}`).join('; ')}`
}
