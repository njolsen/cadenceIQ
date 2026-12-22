// The three-tap morning check-in (CIQ-240): how you slept, how your legs feel and your energy,
// one tap each. It fills in for a wearable: its score is the day's ring when there's no
// wearable score, and the body card reads it. Rules only, nothing goes to AI.
// Saved on the day as schedule_days.modifiers.morning = { sleep, legs, energy, at }.

// Each question's answers, worst first: the index is the points (0, 1, 2).
export const MORNING_QUESTIONS = [
  { key: 'sleep', label: 'Sleep', options: [{ value: 'poor', label: 'Poor' }, { value: 'ok', label: 'OK' }, { value: 'good', label: 'Good' }] },
  { key: 'legs', label: 'Legs', options: [{ value: 'heavy', label: 'Heavy' }, { value: 'normal', label: 'Normal' }, { value: 'fresh', label: 'Fresh' }] },
  { key: 'energy', label: 'Energy', options: [{ value: 'low', label: 'Low' }, { value: 'ok', label: 'OK' }, { value: 'high', label: 'High' }] },
]

// Points added up (0–6) → the ring's 0–100 score. All middle answers (3) sit on the good band's
// edge (67), all worst (0) in the red, all best (6) near the top.
export const MORNING_SCORE = [25, 40, 54, 67, 78, 88, 96]

// What to say about a low answer (the body card's line).
export const MORNING_WORDS = { sleep: { poor: 'Poor sleep' }, legs: { heavy: 'Heavy legs' }, energy: { low: 'Low energy' } }

const points = (q, value) => q.options.findIndex(o => o.value === value)

// A saved check-in with all three answered and valid, else null.
export function cleanMorning(m) {
  if (!m || typeof m !== 'object') return null
  const out = {}
  for (const q of MORNING_QUESTIONS) {
    if (points(q, m[q.key]) < 0) return null
    out[q.key] = m[q.key]
  }
  if (typeof m.at === 'string') out.at = m.at
  return out
}

// The check-in's 0–100 score, or null when it isn't complete.
export function morningScore(m) {
  const c = cleanMorning(m)
  if (!c) return null
  return MORNING_SCORE[MORNING_QUESTIONS.reduce((s, q) => s + points(q, c[q.key]), 0)]
}

// The low answers in words ('Heavy legs and low energy'), or null when none is low.
export function morningLow(m) {
  const c = cleanMorning(m)
  if (!c) return null
  const words = MORNING_QUESTIONS.map(q => MORNING_WORDS[q.key][c[q.key]]).filter(Boolean)
  if (!words.length) return null
  const all = words.map((w, i) => (i ? w.toLowerCase() : w))
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`
}

// { date: score } for the days that have a check-in.
export function morningScores(days = []) {
  return Object.fromEntries(days.map(d => [d?.date, morningScore(d?.morning)]).filter(([date, s]) => date && s != null))
}
