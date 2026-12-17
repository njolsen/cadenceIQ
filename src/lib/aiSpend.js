// AI spend by job (CIQ-151): the rows of Settings → Beta testers → AI spend this month, from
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

// { enabled, models, byJob } → [{ job, label, model, effort, calls, cost, cache }]
export function spendRows({ models = {}, byJob = {} } = {}) {
  return Object.keys(JOB_LABELS).map(job => {
    const m = models[MODEL_JOB[job] ?? job] ?? {}
    const t = byJob[job] ?? {}
    return {
      job, label: JOB_LABELS[job], model: m.model ? modelName(m.model) : '—', effort: m.effort ?? '—',
      calls: t.calls ?? 0, cost: dollars(t.costUsd), cache: cacheShare(t),
    }
  })
}
