// The coach's wording for the Overview (CIQ-71). While the coach is on, Claude rewrites the
// parts of 'So today' and the Coach's take that don't come from rides, once a day, from the
// facts below; the rules text (story.js, coachTake.js) stays for every line built from rides
// (form, yesterday's ride, the week's TSS), so no ride data (Strava's included) is ever sent.
// Claude words the advice; it never changes it: the headline and the choices stay the rules'.

import { toLabel } from './dayTime'

const clip = (s, n) => String(s ?? '').trim().slice(0, n)
const round = v => (Number.isFinite(v) ? Math.round(v) : null)

// What the server may send to Claude for today: the call, the body and the day, the planned
// session, the free window, a race soon, and the coach's rules sentence. Nothing from rides.
// story: todayStory(); take: coachTake() | null; factors: adviceFactors(); planned: today's
// plannedWorkout() | null; best: the longest free window | null; race: nextRace() | null.
export function storyFacts({ story, take, factors = [], planned = null, best = null, race = null }) {
  return {
    call: clip(story.headline, 200),
    body: factors.filter(f => !f.ride).slice(0, 4).map(f => clip(f.text, 200)).filter(Boolean), // never ride numbers
    planned: planned ? { name: clip(planned.name, 120), minutes: round(planned.minutes), tss: round(planned.tss) } : null,
    window: best ? { from: toLabel(best.start), to: toLabel(best.end), minutes: Math.round(best.duration * 60) } : null,
    race: race && race.days <= 14 ? { name: clip(race.name, 120), days: race.days } : null,
    coach: take ? clip(take.sentence, 240) || null : null,
  }
}

// The same facts always give the same key: a saved story is shown only for the facts it was
// written from (the server keeps them with it).
export const factsKey = facts => JSON.stringify(facts)

// The rules story and take with Claude's wording swapped in: { today, take, why } from the
// server (saved per day) → 'So today' = Claude's paragraph + the rules' form and race-form lines; the take's
// sentence and its body reason = Claude's; the ride reasons stay. ai null → unchanged.
const RIDE_LINES = ['form', 'raceForm'] // built from rides: always the rules wording
export function withAiStory(story, take, ai) {
  if (!ai?.today) return { story, take }
  const rideLines = story.lines.filter((_, i) => RIDE_LINES.includes(story.kinds?.[i]))
  const aiStory = { ...story, lines: [ai.today, ...rideLines], ai: true }
  if (!take || !ai.take) return { story: aiStory, take }
  const reasons = take.reasons.map((r, i) => (take.reasonKinds?.[i] === 'body' && ai.why ? ai.why : r))
  return { story: aiStory, take: { ...take, sentence: ai.take, reasons, ai: true } }
}
