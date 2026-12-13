// Why today's advice is what it is (CIQ-21): the inputs that drove it, strongest first, and
// what would change it. Pure; TodayOptions.jsx shows both under the options.

import { trainingRec, NO_WEARABLE_BASE, SCORE_GOOD, SCORE_MEDIUM } from './readiness'
import { minutesText } from './todayPlan'
import { addDays } from '../../../lib/pmc'

const READINESS_CUTS = [45, 75]          // where trainingRec changes with readiness
const WINDOW_CUTS = [0.75, 1.25, 2, 3]   // …and with the best window (hours)
const BASELINE_DAYS = 7
const MIN_BASELINE_DAYS = 3

const mean = xs => (xs.length >= MIN_BASELINE_DAYS ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

// The rider's usual HRV, resting HR and sleep: the average of the saved Whoop days in the
// week before `day` (3+ days with a value, else null). recoveries: { date: Whoop day }.
export function recoveryBaseline(recoveries, day) {
  const start = addDays(day, -BASELINE_DAYS)
  const days = Object.values(recoveries).filter(r => r.date >= start && r.date < day)
  const avg = key => mean(days.map(r => r[key]).filter(v => v != null))
  return { hrv: avg('hrv'), rhr: avg('rhr'), sleep: avg('sleep') }
}

const tone = score => (score >= SCORE_GOOD ? 'good' : score >= SCORE_MEDIUM ? 'medium' : 'bad')
const level = kind => ({ rest: 0, easy: 1, endurance: 2, hard: 3, long: 3 }[kind])

// adviceFactors({ scores, whoop, baseline }) → up to 3 of [{ text, tone: 'good' |
// 'medium' | 'bad' | 'neutral', ride? }], the inputs that weighed most on today's advice.
// ride: true when the text holds numbers from rides (yesterday's ride, or a readiness that
// counts it): those never go to the AI coach (storyFacts()), so no Strava or Garmin data does.
// scores: dayScores() (its deductions: yesterday, calendar, stress, injury, illness);
// whoop: internalHealth(); baseline: recoveryBaseline() | null.
export function adviceFactors({ scores, whoop = {}, baseline = null, limit = 3 }) {
  const out = []
  const add = (weight, text, t, ride = false) => out.push({ weight, text, tone: t, ride })
  const r = scores.adviceReadiness
  const fromRides = (scores.deductions ?? []).some(d => d.key === 'yesterday')

  add(80, `Readiness ${r}`, tone(r), fromRides)
  if (scores.partial) add(60, `No wearable recovery: the score starts from ${NO_WEARABLE_BASE}`, 'neutral')

  // The window: limiting when more time would have meant a bigger day.
  const avail = scores.availHours ?? 0
  const roomy = trainingRec(10, r)
  if (level(roomy.kind) > level(scores.rec.kind)) {
    add(90, avail > 0 ? `Only a ${minutesText(Math.round(avail * 60))} free window` : 'No free window today', 'bad')
  } else if (avail >= 3) {
    add(30, `${minutesText(Math.round(avail * 60))} free window`, 'good')
  }

  // What's behind the recovery score, against the rider's own week.
  if (whoop.recovery != null) {
    if (whoop.hrv != null && baseline?.hrv) {
      const pct = Math.round(((whoop.hrv - baseline.hrv) / baseline.hrv) * 100)
      if (Math.abs(pct) >= 5) add(50 + Math.abs(pct), `HRV ${pct < 0 ? 'down' : 'up'} ${Math.abs(pct)}% on your 7-day average`, pct < 0 ? 'bad' : 'good')
    } else if (whoop.hrvTrend === 'down' || whoop.hrvTrend === 'up') {
      add(35, `HRV ${whoop.hrvTrend} since yesterday`, whoop.hrvTrend === 'down' ? 'bad' : 'good')
    }
    if (whoop.rhr != null && baseline?.rhr) {
      const diff = Math.round(whoop.rhr - baseline.rhr)
      if (Math.abs(diff) >= 3) add(45 + Math.abs(diff) * 3, `Resting HR ${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} bpm on your average`, diff > 0 ? 'bad' : 'good')
    }
    if (whoop.sleep != null) {
      const h = Math.round(whoop.sleep * 10) / 10
      if (h < 7) add(50 + (7 - h) * 20, `Only ${h} h of sleep`, 'bad')
      else if (h >= 8) add(35, `${h} h of sleep`, 'good')
    }
  }

  // What took the score down: yesterday's ride, the calendar, what the rider reported.
  const TEXT = {
    yesterday: d => `Yesterday's ride, ${d.detail}`,
    calendar: d => `Full calendar, ${d.detail}`,
    stress: d => `${cap(d.detail)} stress`,
    injury: d => `${cap(d.detail)} injury`,
    illness: d => (d.detail === 'sick' ? 'Feeling sick' : 'Head cold'),
  }
  for (const d of scores.deductions ?? []) add(40 + d.points, `${TEXT[d.key](d)}: −${d.points}`, 'bad', d.key === 'yesterday')
  if (scores.cap) add(95, `${scores.cap.key === 'illness' ? 'Sick' : 'A major injury'}: readiness capped at ${scores.cap.max}`, 'bad')

  return out.sort((a, b) => b.weight - a.weight).slice(0, limit).map(({ text, tone: t, ride }) => (ride ? { text, tone: t, ride } : { text, tone: t }))
}

const cap = s => s[0].toUpperCase() + s.slice(1)

// adviceChanges({ scores }) → [text]: the nearest changes in readiness or free time that would
// change today's advice, e.g. 'Readiness 75+ (now 68): Threshold / tempo · 90–120 min'.
export function adviceChanges({ scores }) {
  const out = []
  const r = scores.adviceReadiness
  const avail = scores.availHours ?? 0
  const rec = scores.rec

  const up = READINESS_CUTS.find(c => c > r && trainingRec(avail, c).label !== rec.label)
  if (up != null) out.push(`Readiness ${up}+ (now ${r}): ${trainingRec(avail, up).label}`)

  const wider = WINDOW_CUTS.find(c => c > avail && trainingRec(c, r).label !== rec.label)
  if (wider != null) out.push(`A ${minutesText(wider * 60)} window (now ${minutesText(Math.round(avail * 60))}): ${trainingRec(wider, r).label}`)

  const down = [...READINESS_CUTS].reverse().find(c => c <= r && trainingRec(avail, c - 1).label !== rec.label)
  if (down != null) out.push(`Readiness under ${down}: ${trainingRec(avail, down - 1).label}`)
  return out
}
