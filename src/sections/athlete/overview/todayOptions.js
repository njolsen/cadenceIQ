// The Overview's choices for today (CIQ-79, reworked in CIQ-83): Easier, Plan says (today's
// planned workout, or the coach's pick when nothing is planned) and Push yourself, plus the
// coach's version of the day. Pure; TodayOptions.jsx shows them, coachTake.js words the coach.
//
// Steps: 0 rest, 1 easy spin, 2 endurance, 3 a hard day (threshold intervals, or a long ride
// when the day is long), 4 a bigger version of step 3. The middle choice sets the step: the
// planned workout's, else the advice's (trainingRec()). Each choice is a real workout (builder
// blocks), scored with plannedWorkout() exactly as the week strip scores the calendar, so
// "Do this" puts on the calendar what the choice shows.

import { stepLoad, pmcSeries, addDays } from '../../../lib/pmc'
import { plannedWorkout, minutesText } from './todayPlan'
import { SCORE_MEDIUM, bodyLimit } from './readiness'
import { biggerPlan, trimmedPlan, asWorkout } from './planVariants'
import { forecastOff } from '../season/raceForecast'

// Choice keys saved in schedule_days.choice.option. 'conservative' / 'balanced' / 'ambitious'
// are picks saved before CIQ-83; they still read as the closest new name.
export const ROLE_LABEL = {
  easier: 'Easier', plan: 'Plan says', pick: "Coach's pick", push: 'Push yourself', coach: "Coach's version",
  conservative: 'Easier', balanced: "Coach's pick", ambitious: 'Push yourself',
}

const STEP_OF_KIND = { rest: 0, easy: 1, endurance: 2, hard: 3, long: 3 }
const DEEP_FORM = -30        // form (TSB) at or below this: nothing harder than the advice
const HEAVY_WEEK = 1.4       // last 7 days' TSS over this × the usual week (CTL × 7): same
const MIN_CTL_FOR_WEEK = 20  // below this fitness, a "usual week" means too little to compare

const floor15 = m => Math.floor(m / 15) * 15

// The stricter of two limits ({ max step, minutes, why }), either of which may be null.
export function mergeLimits(a, b) {
  if (!a || !b) return a ?? b ?? null
  const max = Math.min(a.max, b.max)
  const minutes = [a.minutes, b.minutes].filter(m => m != null)
  const strict = a.max < b.max || (a.max === b.max && (a.minutes ?? Infinity) <= (b.minutes ?? Infinity)) ? a : b
  return { max, minutes: minutes.length ? Math.min(...minutes) : null, why: strict.why }
}

// Builder blocks, in the shape WorkoutBuilder saves (ids included).
let blockSeq = 0
const block = (type, fields) => ({ id: `opt-${++blockSeq}`, type, ...fields })
const steady = (durationMin, ftpPct) => block('recovery', { durationMin, ftpPct })
const warmup = (durationMin, ftpPct = 55) => block('warmup', { durationMin, ftpPct })
const cooldown = () => block('cooldown', { durationMin: 10, ftpPct: 50 })
const intervals = (sets, workMin, restMin, workFtpPct, restFtpPct) => block('hard_easy', { sets, workMin, restMin, workFtpPct, restFtpPct })

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// Threshold intervals filling `m` minutes: 15 min warm-up, n × (8 on / 4 off), Z2 filler, cool-down.
function thresholdBlocks(m, minSets, maxSets, workPct) {
  const n = clamp(Math.floor((m - 25) / 12), minSets, maxSets)
  const filler = m - 25 - n * 12
  return { n, blocks: [warmup(15, 60), intervals(n, 8, 4, workPct, 55), ...(filler > 0 ? [steady(filler, 65)] : []), cooldown()] }
}

// The workout for a step within `avail` free minutes, or null when it doesn't fit.
// base: 'long' when the advice is a long ride (steps 3–4 are then long rides), else 'hard'.
function template(step, base, avail) {
  if (step === 0) return { name: 'Rest day', blocks: [] }
  if (step === 1) {
    if (avail < 30) return null
    const m = floor15(Math.min(60, avail))
    return { name: 'Easy spin', blocks: [steady(m, 60)] }
  }
  if (step === 2) {
    if (avail < 60) return null
    const m = floor15(Math.min(avail < 120 ? 90 : avail < 180 ? 120 : 135, avail)) // under 2.5 h, or the journal calls it long
    return { name: 'Endurance ride', blocks: [warmup(10), steady(m - 20, 72), cooldown()] }
  }
  if (base === 'long') {
    if (avail < 180) return null
    if (step === 3) {
      const m = floor15(Math.min(240, avail))
      return { name: 'Long ride', blocks: [warmup(10), steady(m - 20, 70), cooldown()] }
    }
    const m = floor15(Math.min(300, avail))
    const z2 = m - 20 - 60
    return { name: 'Long ride with tempo', blocks: [warmup(10), steady(Math.ceil(z2 / 2), 70), intervals(3, 15, 5, 85, 65), steady(Math.floor(z2 / 2), 70), cooldown()] }
  }
  if (avail < 60) return null
  if (step === 3) {
    const { n, blocks } = thresholdBlocks(floor15(Math.min(avail < 120 ? 90 : 120, avail)), 2, 6, 95)
    return { name: `Threshold ${n}×8`, blocks }
  }
  const { n, blocks } = thresholdBlocks(floor15(Math.min(150, avail)), 3, 8, 100)
  return { name: `Threshold ${n}×8 at 100%`, blocks }
}

const EASIER_WHY = {
  0: 'Take the day off: the surest way to absorb recent training.',
  1: 'An easy spin instead: keeps the legs turning for very little fatigue.',
  2: 'Steady Z2 instead: still builds fitness, costs less recovery.',
}
const PUSH_WHY = {
  1: 'If you feel better than the numbers say, a short spin is fine.',
  2: 'If the legs feel good, steady Z2 adds aerobic work.',
  hard3: 'If you feel fresh, threshold intervals make the most of the window.',
  long3: 'A long Z2 ride, if you feel up to it.',
  hard4: 'More, harder threshold work: only if you feel genuinely fresh.',
  long4: 'Tempo blocks on the long ride: only if you feel genuinely fresh.',
}

// What the rider's recent load looks like, from their rides: yesterday's fitness and fatigue
// (lib/pmc.js), the last 7 days' TSS and what today's rides have added so far.
// → { ctl, atl, yesterdayTss (readiness' fresh score, CIQ-124), last7Tss, doneTss }
// (ctl / atl null without ride history).
export function loadContext(rides, day) {
  const series = pmcSeries(rides, addDays(day, -1))
  const last = series[series.length - 1] ?? null
  const weekStart = addDays(day, -7)
  const yesterday = addDays(day, -1)
  let last7 = 0, done = 0, yTss = 0
  for (const r of rides) {
    if (r.date >= weekStart && r.date < day) last7 += r.est_tss || 0
    else if (r.date === day) done += r.est_tss || 0
    if (r.date === yesterday) yTss += r.est_tss || 0
  }
  return {
    ctl: last?.ctl ?? null, atl: last?.atl ?? null, yesterdayTss: Math.round(yTss),
    last7Tss: Math.round(last7), doneTss: Math.round(done),
  }
}

// todayOptions({ scores, load, planned, race, week }) →
//   { options: [easier, plan | pick, push], coach: { matches, option, change },
//     form: this morning's TSB | null, last7Tss, usualWeek: CTL × 7 | null, week }
// Each option: { role, step, name, kind, minutes, tss, zones, blocks, why, note, capped,
//   blocked, planned, tomorrowTsb, weekTss, workout: { type: 'bike', name, blocks, totalMin, tss } | null }.
// scores: dayScores() (rec, availHours, adviceReadiness); load: loadContext();
// planned: today's planned bike workout from the calendar (raw item), else its Rest day (CIQ-222) | null;
// race: nextRace(races, today) (days 0 = today) + { forecast: raceForecasts()[id] } on today (CIQ-142) | null; week: weekStrip() (doneTss, target) | null.
// The middle choice is the planned workout ('plan', already on the calendar, so no `workout`
// to add) or, with nothing planned, the advice ('pick'). Easier is a step down, Push yourself
// a step up (the plan made bigger when there is one); Push yourself is `blocked`, with the
// reason in `capped`, when readiness is red, a race is ≤ 2 days away, form is deep, the week
// is heavy or the window is too short. coach: what the coach would ride: `matches` names the
// choice it agrees with ('plan' / 'pick' / 'easier'), else `option` is its own version (the
// plan trimmed, or the advice's workout) and `change` says what changed.
// limit: easing back after time off (CIQ-182, planAdjust.js choiceLimit()): { max step, why };
// merged with what the body allows today (CIQ-188, bodyLimit(): injury, illness, the wearable's
// recovery): { max step, minutes }. Nothing offered goes past it; a plan that does gets a note
// and the coach's version keeps to it.
export function todayOptions({ scores, load = null, planned = null, race = null, week = null, limit: timeOffLimit = null }) {
  const limit = mergeLimits(timeOffLimit, bodyLimit(scores.body))
  const window = Math.round((scores.availHours ?? 0) * 60)
  const avail = limit?.minutes != null ? Math.min(window, limit.minutes) : window
  const readiness = scores.adviceReadiness
  const hasLoad = load?.ctl != null && load?.atl != null
  const form = hasLoad ? Math.round(load.ctl - load.atl) : null
  const usualWeek = hasLoad && load.ctl >= MIN_CTL_FOR_WEEK ? Math.round(load.ctl * 7) : null

  // A planned workout saved without a TSS gets one from its blocks; a planned Rest day (CIQ-222) is step 0.
  const plannedInfo = planned?.type === 'rest' ? { minutes: 0, tss: 0, zones: [], kind: 'rest' }
    : planned ? plannedWorkout(planned.tss == null && planned.blocks?.length ? { ...planned, tss: asWorkout('', planned.blocks).tss } : planned) : null
  const hasPlan = Boolean(plannedInfo?.kind)
  const base = (hasPlan ? plannedInfo.kind : scores.rec.kind) === 'long' ? 'long' : 'hard'
  const fits = step => template(step, base, avail) != null

  // The advice, stepped down until it fits the window.
  let advice = STEP_OF_KIND[scores.rec.kind] ?? 0
  while (advice > 0 && template(advice, scores.rec.kind === 'long' ? 'long' : 'hard', avail) == null) advice--
  if (limit) advice = Math.min(advice, limit.max)
  const mid = hasPlan ? Math.min(STEP_OF_KIND[plannedInfo.kind], limit?.max ?? 4) : advice

  function build(role, { step, name, info, blocks = null, why, note = null, planned: isPlanned = false }) {
    const tomorrow = hasLoad ? stepLoad(load, (load.doneTss ?? 0) + (info.tss ?? 0)).tsb : null
    const workout = !isPlanned && blocks?.length ? asWorkout(name, blocks) : null
    return {
      role, step, name, kind: info.kind ?? 'rest', minutes: info.minutes ?? 0, tss: info.tss ?? 0, zones: info.zones ?? [],
      blocks: blocks ?? [], why, note, capped: null, blocked: false, planned: isPlanned,
      tomorrowTsb: tomorrow == null ? null : Math.round(tomorrow),
      weekTss: week ? week.doneTss + (info.tss ?? 0) : null,
      workout,
    }
  }
  const fromBlocks = (name, blocks) => plannedWorkout(asWorkout(name, blocks))
  function fromTemplate(role, step, b, why, within = avail) {
    while (step > 0 && template(step, b, within) == null) step--
    const t = template(step, b, within)
    if (step === 0 || !t.blocks.length) return build(role, { step: 0, name: t.name, info: { minutes: 0, tss: 0, zones: [], kind: 'rest' }, why })
    return build(role, { step, name: t.name, info: fromBlocks(t.name, t.blocks), blocks: t.blocks, why })
  }

  // The middle: the plan, or the coach's pick.
  let middle
  if (hasPlan) {
    const name = planned.name || 'Planned workout'
    const overLimit = limit && (STEP_OF_KIND[plannedInfo.kind] > limit.max || (limit.minutes != null && plannedInfo.minutes > limit.minutes))
    const note = overLimit ? `More than today allows. ${limit.why}`
      : plannedInfo.minutes > window ? (window > 0 ? `Longer than your longest free window (${minutesText(window)}).` : 'No free window today.') : null
    middle = build('plan', { step: mid, name, info: plannedInfo, blocks: planned.blocks, why: planned.type === 'rest' ? 'A rest day in your plan.' : 'On your calendar for today.', note, planned: true })
  } else {
    middle = fromTemplate('pick', mid, base, limit && STEP_OF_KIND[scores.rec.kind] > limit.max ? limit.why : scores.rec.desc)
  }

  // Easier: a step down that fits.
  // With a plan, no longer than the plan, so it really is the lighter day.
  const easierWithin = hasPlan ? Math.min(avail, Math.max(plannedInfo.minutes, 60)) : avail
  let e = Math.max(0, mid - 1)
  while (e > 0 && template(e, base, easierWithin) == null) e--
  const easier = fromTemplate('easier', e, base, e === mid ? 'Nothing easier than a day off.' : EASIER_WHY[e], easierWithin)

  // Push yourself: a step up, unless something says not to.
  let max = 4, capped = null
  if (readiness != null && readiness < SCORE_MEDIUM) {
    max = 1
    capped = `Readiness is in the red (${readiness}), so an easy spin is as far as it's worth going.`
  } else if (race && race.days <= 2) {
    max = advice
    capped = race.days === 0 ? `Race day (${race.name}): save it for the race.` : `${race.name} is in ${race.days} day${race.days === 1 ? '' : 's'}: nothing harder than the advice.`
  } else if (race && race.days <= 14 && race.forecast?.status === 'fatigued' && forecastOff(race.forecast)) {
    max = advice
    capped = `${race.name} is in ${race.days} days and the plan already gets you there too tired (form ${race.forecast.tsb > 0 ? '+' : ''}${race.forecast.tsb} projected): not today.`
  } else if (form != null && form <= DEEP_FORM) {
    max = advice
    capped = `Form is already ${form}: going harder than the advice only digs deeper.`
  } else if (usualWeek && load.last7Tss > usualWeek * HEAVY_WEEK) {
    max = advice
    capped = `${load.last7Tss} TSS in the last 7 days is well above your usual week (${usualWeek}), so not today.`
  }
  if (limit && limit.max < max) { max = limit.max; capped = limit.why }
  const up = mid + 1
  let push = null
  if (up <= max) {
    const bigger = hasPlan && planned.blocks?.length && !(limit?.minutes != null && plannedInfo.minutes >= limit.minutes) ? biggerPlan(planned, avail) : null
    if (bigger) {
      push = build('push', { step: up, name: bigger.name, info: fromBlocks(bigger.name, bigger.blocks), blocks: bigger.blocks, why: `The plan with more: ${bigger.change}. Only if you feel genuinely fresh.` })
    } else {
      let p = up
      while (p > mid && !fits(p)) p--
      if (p > mid) push = fromTemplate('push', p, base, p <= 2 ? PUSH_WHY[p] : PUSH_WHY[`${base}${p}`])
      else capped = limit?.minutes != null && avail < window ? limit.why : avail > 0 ? `Capped by your longest free window (${minutesText(avail)}).` : 'No free window today.'
    }
  }
  if (!push) push = { ...build('push', { step: mid, name: 'Not today', info: {}, why: '' }), kind: null, tss: null, tomorrowTsb: null, weekTss: null, blocked: true }
  push.capped = capped

  // The coach's version: agree with a choice, or trim the plan toward the advice.
  let coach = { matches: hasPlan ? 'plan' : 'pick', option: null, change: null }
  const planOver = hasPlan && limit && (STEP_OF_KIND[plannedInfo.kind] > limit.max || (limit.minutes != null && plannedInfo.minutes > limit.minutes))
  if (planOver) {
    // The plan goes past what the body allows: trim it to the length when its kind is allowed,
    // else the allowed step's own workout.
    const trimmed = STEP_OF_KIND[plannedInfo.kind] <= limit.max && planned.blocks?.length ? trimmedPlan(planned, avail) : null
    if (trimmed) {
      coach = { matches: null, change: trimmed.change, option: build('coach', { step: mid, name: trimmed.name, info: fromBlocks(trimmed.name, trimmed.blocks), blocks: trimmed.blocks, why: `The plan, trimmed: ${trimmed.change}. ${limit.why}` }) }
    } else {
      const step = Math.min(advice, limit.max)
      coach = step === easier.step ? { matches: 'easier', option: null, change: null }
        : { matches: null, change: null, option: fromTemplate('coach', step, base, limit.why) }
    }
  } else if (hasPlan) {
    const tooLong = plannedInfo.minutes > avail
    if (advice < mid || tooLong) {
      const trimmed = planned.blocks?.length && (advice >= 2 || (tooLong && advice >= mid)) ? trimmedPlan(planned, avail, { lighter: advice < mid }) : null
      if (trimmed) {
        coach = { matches: null, change: trimmed.change, option: build('coach', { step: Math.min(mid, Math.max(advice, 2)), name: trimmed.name, info: fromBlocks(trimmed.name, trimmed.blocks), blocks: trimmed.blocks, why: `The plan, trimmed: ${trimmed.change}.` }) }
      } else {
        const step = Math.min(advice, mid)
        if (step === easier.step) coach = { matches: 'easier', option: null, change: null }
        else coach = { matches: null, change: null, option: fromTemplate('coach', step, scores.rec.kind === 'long' ? 'long' : 'hard', scores.rec.desc) }
      }
    }
  }

  return {
    options: [easier, middle, push],
    coach,
    form,
    last7Tss: load?.last7Tss ?? null,
    usualWeek,
    week,
    race,
  }
}

// The option the coach would ride: its own version, or the choice it agrees with.
export function coachCall(result) {
  if (!result) return null
  return result.coach.option ?? result.options.find(o => o.role === result.coach.matches) ?? null
}
