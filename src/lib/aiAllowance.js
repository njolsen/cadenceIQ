// What's left of a rider's AI allowance (CIQ-160), in words, from GET /api/coach/status's
// `allowance` (questions this month) and `plans` (AI plans this season). The numbers come from
// limitFor() in lib/tiers.js on the server; nothing is counted here. Pure, so it's tested alone.

import { TIERS, limitFor } from './tiers'

const WORDS = {
  coachChat: { one: 'question', many: 'questions', when: 'this month' },
  aiPlans: { one: 'AI plan', many: 'AI plans', when: 'this season' },
}

const noun = (w, n) => (n === 1 ? w.one : w.many)
const dateWords = iso => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

// The first tier above `tier` that gives more of the feature (for 'More in Peak'), or null.
export function moreIn(tier, feature) {
  const rank = TIERS.find(t => t.key === tier)?.rank ?? 0
  const have = limitFor(tier, feature)
  if (have === null) return null
  return TIERS.find(t => t.rank > rank && (limitFor(t.key, feature) === null || limitFor(t.key, feature) > have)) ?? null
}

// One allowance → { text, share, out } or null (nothing to say: no allowance read).
//   text:  '97 of 100 questions left this month', 'No questions left this month: they come back
//          on January 1', 'No limit on AI plans', 'AI plans are part of Base'
//   share: 0–1 used, for the meter (null with no limit or none on the tier)
//   out:   nothing left (or none on the tier)
export function allowanceLine(a) {
  const w = a && WORDS[a.feature]
  if (!w) return null
  const cap = s => s[0].toUpperCase() + s.slice(1)
  if (a.limit === null) return { text: `No limit on ${w.many}`, share: null, out: false }
  if (a.limit === 0) return { text: `${cap(w.many)} are part of a paid plan`, share: null, out: true }
  if (a.left > 0) return { text: `${a.left} of ${a.limit} ${noun(w, a.limit)} left ${w.when}`, share: Math.min(1, a.used / a.limit), out: false }
  const back = a.resets ? `: they come back on ${dateWords(a.resets)}` : ''
  return { text: `No ${w.many} left ${w.when}${back}`, share: 1, out: true }
}
