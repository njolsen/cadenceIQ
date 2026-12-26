// The today bar's call (CIQ-241): the plan stands unless fatigue is clearly off the rider's own
// normal. Pure, rules only, no AI. Signals, each against the rider's own normal:
//   form: form (TSB as a % of CTL) below the block's usual line (FORM_LINE) is tired, at or above
//         zero is fresh (the readiness formula's form part);
//   recovery: the wearable's recovery RECOVERY_OFF or more below the rider's own 30-day average is
//         tired, as far above is fresh (only once there is an average, `usual`); a red recovery
//         (under SCORE_MEDIUM) is tired whatever the average;
//   logged: stress (moderate or severe), an injury or an illness on today's check-in is tired;
//   morning: the three-tap check-in (CIQ-240), only without a wearable recovery: MORNING_TIRED or
//         lower is tired, MORNING_FRESH or higher is fresh.
// Any tired signal → 'tired' (offer the easier choice); fresh signals and none tired → 'fresh'
// (offer the harder one, unless todayOptions() blocks it); else 'normal' (say nothing).

import { SCORE_MEDIUM, injuryLevel } from './readiness'
import { morningScore } from './morningCheckIn.js'
import { minutesText as minutes } from './todayPlan'
import { coachCall } from './todayOptions'

export const CALL = {
  RECOVERY_OFF: 15,   // points of recovery from the rider's own average
  MORNING_TIRED: 40,  // morning check-in score at or below: two answers below the middle
  MORNING_FRESH: 88,  // at or above: two answers above the middle
}

const STRESS_TIRED = ['moderate', 'severe']
const ILLNESS = { mild: 'a head cold', sick: 'feeling sick', severe: 'feeling very sick' }

const joinWords = w => (w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}` : w[0])

// scores: dayScores() for today; day: today's saved day (stress / injury / illness / morning).
// → { call: 'normal' | 'tired' | 'fresh', reasons: [words], line: one sentence | null }
export function fatigueCall({ scores, day = null }) {
  const tired = []
  const fresh = []
  const part = key => scores?.parts?.find(p => p.key === key) ?? null

  const form = part('form')
  if (form) {
    if (form.value < form.line) tired.push('form is lower than usual for this block')
    else if (form.value >= 0) fresh.push('form is above zero')
  }

  const recovery = part('recovery')
  if (recovery) {
    const v = Math.round(recovery.value)
    const gap = recovery.value - recovery.ref
    if (recovery.value < SCORE_MEDIUM) tired.push(`recovery is ${v}`)
    else if (recovery.usual && gap <= -CALL.RECOVERY_OFF) tired.push(`recovery is ${v}, below your usual ${Math.round(recovery.ref)}`)
    else if (recovery.usual && gap >= CALL.RECOVERY_OFF) fresh.push(`recovery is ${v}, above your usual ${Math.round(recovery.ref)}`)
  }

  if (day) {
    if (STRESS_TIRED.includes(day.stress)) tired.push(`${day.stress} stress`)
    const injury = injuryLevel(day.injury)
    if (injury !== 'none') tired.push(injury === 'severe' ? 'an injury that stops training' : 'a minor injury')
    if (ILLNESS[day.illness]) tired.push(ILLNESS[day.illness])
    const morning = recovery ? null : morningScore(day.morning)
    if (morning != null && morning <= CALL.MORNING_TIRED) tired.push('a rough morning check-in')
    else if (morning != null && morning >= CALL.MORNING_FRESH) fresh.push('a good morning check-in')
  }

  if (tired.length) return { call: 'tired', reasons: tired, line: `More tired than usual: ${joinWords(tired)}.` }
  if (fresh.length) return { call: 'fresh', reasons: fresh, line: `Fresher than usual: ${joinWords(fresh)}.` }
  return { call: 'normal', reasons: [], line: null }
}

// The swap the bar offers (or null): the coach's lighter version (else Easier) when tired, the harder one when fresh;
// nothing once a choice is saved, on a day off, or when the swap isn't a real alternative.
// result: todayOptions() (null on a day off); choice: schedule_days.choice.
export function todaySwap({ call, result, choice = null }) {
  if (!result || choice || call.call === 'normal') return null
  const [easier, plan, push] = result.options
  if (plan.role !== 'plan') return null // no plan: the bar has nothing to keep
  if (call.call === 'tired') {
    // The coach's own version when it has one (the plan trimmed, or what the body allows),
    // else the Easier choice.
    const coach = coachCall(result)
    const lighter = coach && coach.role !== 'plan' ? coach : easier
    if (lighter.step >= plan.step && lighter.minutes >= plan.minutes) return null
    return { kind: 'easier', option: lighter, line: call.line, offer: `${lighter.name}${lighter.minutes ? ` · ${minutes(lighter.minutes)}` : ''} instead` }
  }
  if (push.blocked) return null
  return { kind: 'harder', option: push, line: call.line, offer: `If you want it: ${push.name}${push.minutes ? ` · ${minutes(push.minutes)}` : ''}` }
}
