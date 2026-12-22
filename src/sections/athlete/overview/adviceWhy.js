// Why today's advice is what it is (CIQ-21): the inputs that drove it, strongest first, and
// what would change it. Pure; TodayOptions.jsx shows both under the options.

import { trainingRec, partText, lifeText, ORDINARY_DAY, SCORE_GOOD, SCORE_MEDIUM, bodyLimit } from './readiness'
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
// ride: true when the text holds numbers from rides (the past's parts: fresh and form, or a
// readiness that counts them) or from Oura (CIQ-170: its readings, a recovery part or cap from
// them, and a readiness that counts them): those never go to the AI coach (storyFacts()), so no
// Strava, Garmin or Oura data does.
// scores: dayScores() (its parts: past fresh / form, present recovery / life with its items;
// its outlook);
// whoop: internalHealth(); baseline: recoveryBaseline() | null.
// scoreless (CIQ-234): the Overview no longer shows a readiness score, so its reasons say
// what moved the advice without the score or the parts' /100 numbers.
export function adviceFactors({ scores, whoop = {}, baseline = null, limit = 3, scoreless = false }) {
  const out = []
  const add = (weight, text, t, ride = false) => out.push({ weight, text, tone: t, ride })
  const r = scores.adviceReadiness
  const parts = scores.parts ?? []
  const oura = whoop.source === 'oura'
  const noAi = p => p.group === 'past' || (oura && p.key === 'recovery')

  if (!scoreless) add(80, `Readiness ${r}`, tone(r), parts.some(noAi))

  // What the body allows today (CIQ-188): it shapes every choice, so it comes right after the score.
  const body = bodyLimit(scores.body)
  // No training at all already reads in the cap's line, so it isn't said twice.
  if (body && (body.max > 0 || !scores.cap)) add(78, body.why.replace(/\.$/, ''), 'bad', oura && scores.body?.recovery != null)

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
      if (Math.abs(pct) >= 5) add(50 + Math.abs(pct), `HRV ${pct < 0 ? 'down' : 'up'} ${Math.abs(pct)}% on your 7-day average`, pct < 0 ? 'bad' : 'good', oura)
    } else if (whoop.hrvTrend === 'down' || whoop.hrvTrend === 'up') {
      add(35, `HRV ${whoop.hrvTrend} since yesterday`, whoop.hrvTrend === 'down' ? 'bad' : 'good', oura)
    }
    if (whoop.rhr != null && baseline?.rhr) {
      const diff = Math.round(whoop.rhr - baseline.rhr)
      if (Math.abs(diff) >= 3) add(45 + Math.abs(diff) * 3, `Resting HR ${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} bpm on your average`, diff > 0 ? 'bad' : 'good', oura)
    }
    if (whoop.sleep != null) {
      const h = Math.round(whoop.sleep * 10) / 10
      if (h < 7) add(50 + (7 - h) * 20, `Only ${h} h of sleep`, 'bad', oura)
      else if (h >= 8) add(35, `${h} h of sleep`, 'good', oura)
    }
  }

  // What moved the score: each part well above or below an ordinary day (70), and each thing
  // that took the life score down.
  for (const p of parts) {
    if (p.key === 'life') {
      for (const i of p.items) add(40 + (-i.points * p.weight), scoreless ? lifeText(i) : `${lifeText(i)}: life −${-i.points}`, 'bad')
      continue
    }
    const off = p.score - ORDINARY_DAY
    if (Math.abs(off) < 10) continue
    add(40 + Math.abs(off) * p.weight, scoreless ? partText(p, scores.outlook) : `${partText(p, scores.outlook)}: ${p.score}/100`, off > 0 ? 'good' : 'bad', noAi(p))
  }
  // What it was judged against: the phase and a race close by (from the plan, not from rides).
  const o = scores.outlook
  if (o?.race && o.race.days <= 14) add(70, `${o.label}: an ${o.race.priority[0]} race in ${o.race.days} ${o.race.days === 1 ? 'day' : 'days'}`, 'neutral')
  else if (o && o.phase !== 'none') add(30, `${o.label} phase`, 'neutral')
  const CAP = { illness: 'Sick', injury: 'A minor injury', recovery: 'A red recovery', noData: 'Only your day to go on (no rides yet, no wearable)' }
  const SEVERE_CAP = { illness: 'Very sick', injury: 'A major injury (can\'t train)' }
  const capText = cap => (cap.level === 'severe' && SEVERE_CAP[cap.key]) || CAP[cap.key]
  if (scores.cap) add(95, scoreless ? capText(scores.cap) : `${capText(scores.cap)}: readiness capped at ${scores.cap.max}`, 'bad', oura && scores.cap.key === 'recovery')

  return out.sort((a, b) => b.weight - a.weight).slice(0, limit).map(({ text, tone: t, ride }) => (ride ? { text, tone: t, ride } : { text, tone: t }))
}

// adviceChanges({ scores }) → [text]: the nearest changes in readiness or free time that would
// change today's advice, e.g. 'Readiness 75+ (now 68): Threshold / tempo · 90–120 min'.
// scoreless (CIQ-234): only the window changes, never a readiness number.
export function adviceChanges({ scores, scoreless = false }) {
  const out = []
  const r = scores.adviceReadiness
  const avail = scores.availHours ?? 0
  const rec = scores.rec

  const up = READINESS_CUTS.find(c => c > r && trainingRec(avail, c).label !== rec.label)
  if (up != null && !scoreless) out.push(`Readiness ${up}+ (now ${r}): ${trainingRec(avail, up).label}`)

  const wider = WINDOW_CUTS.find(c => c > avail && trainingRec(c, r).label !== rec.label)
  if (wider != null) out.push(`A ${minutesText(wider * 60)} window (now ${minutesText(Math.round(avail * 60))}): ${trainingRec(wider, r).label}`)

  const down = [...READINESS_CUTS].reverse().find(c => c <= r && trainingRec(avail, c - 1).label !== rec.label)
  if (down != null && !scoreless) out.push(`Readiness under ${down}: ${trainingRec(avail, down - 1).label}`)
  return out
}
