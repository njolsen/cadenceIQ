// The Overview's three options for today (CIQ-79): one step easier than the advice, the
// advice itself, and one step harder. Pure; TodayOptions.jsx shows them.
//
// Steps: 0 rest, 1 easy spin, 2 endurance, 3 the advice's hard day (threshold intervals, or a
// long ride when the advice is long), 4 a bigger version of step 3. Balanced is always the
// step of trainingRec()'s kind, so it never disagrees with the advice. Each option is a real
// workout (builder blocks), scored with plannedWorkout() exactly as Today's plan scores the
// calendar, so "Do this" puts on the calendar what the option shows.

import { plannedTss } from '../../../lib/tss'
import { stepLoad, pmcSeries, addDays } from '../../../lib/pmc'
import { workoutSegments } from '../calendar/workout-builder/workoutMath'
import { plannedWorkout, minutesText } from './todayPlan'
import { SCORE_MEDIUM } from './readiness'

export const ROLES = ['conservative', 'balanced', 'ambitious']
export const ROLE_LABEL = { conservative: 'Conservative', balanced: 'Balanced', ambitious: 'Ambitious' }

const STEP_OF_KIND = { rest: 0, easy: 1, endurance: 2, hard: 3, long: 3 }
const DEEP_FORM = -30        // form (TSB) at or below this: nothing harder than the advice
const HEAVY_WEEK = 1.4       // last 7 days' TSS over this × the usual week (CTL × 7): same
const MIN_CTL_FOR_WEEK = 20  // below this fitness, a "usual week" means too little to compare

const floor15 = m => Math.floor(m / 15) * 15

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

const CONSERVATIVE_WHY = {
  0: 'Take the day off: the surest way to absorb recent training.',
  1: 'An easy spin instead: keeps the legs turning for very little fatigue.',
  2: 'Steady Z2 instead: still builds fitness, costs less recovery.',
}
const AMBITIOUS_WHY = {
  1: 'If you feel better than the numbers say, a short spin is fine.',
  2: 'If the legs feel good, steady Z2 adds aerobic work.',
  hard3: 'If you feel fresh, threshold intervals make the most of the window.',
  long3: 'A long Z2 ride, if you feel up to it.',
  hard4: 'More, harder threshold work: only if you feel genuinely fresh.',
  long4: 'Tempo blocks on the long ride: only if you feel genuinely fresh.',
}

// What the rider's recent load looks like, from their rides: yesterday's fitness and fatigue
// (lib/pmc.js), the last 7 days' TSS and what today's rides have added so far.
// → { ctl, atl, last7Tss, doneTss } (ctl / atl null without ride history).
export function loadContext(rides, day) {
  const series = pmcSeries(rides, addDays(day, -1))
  const last = series[series.length - 1] ?? null
  const weekStart = addDays(day, -7)
  let last7 = 0, done = 0
  for (const r of rides) {
    if (r.date >= weekStart && r.date < day) last7 += r.est_tss || 0
    else if (r.date === day) done += r.est_tss || 0
  }
  return { ctl: last?.ctl ?? null, atl: last?.atl ?? null, last7Tss: Math.round(last7), doneTss: Math.round(done) }
}

// todayOptions({ scores, load, planned, race }) →
//   { options: [{ role, step, name, kind, minutes, tss, zones, why, capped, planned,
//                 tomorrowTsb, workout: { type: 'bike', name, blocks, totalMin, tss } | null }],
//     form: this morning's TSB | null, last7Tss, usualWeek: CTL × 7 | null }
// scores: dayScores() (rec, availHours, adviceReadiness); load: loadContext();
// planned: today's planned bike workout from the calendar (raw item) | null;
// race: nextRace(races, today) (days 0 = today) | null.
// An option the calendar already has (planned, same step, fits the window) uses that workout
// and has no `workout` to add. capped: why ambitious stops short of one step harder.
export function todayOptions({ scores, load = null, planned = null, race = null }) {
  const avail = Math.round((scores.availHours ?? 0) * 60)
  const readiness = scores.adviceReadiness
  const base = scores.rec.kind === 'long' ? 'long' : 'hard'
  const fits = step => template(step, base, avail) != null
  const hasLoad = load?.ctl != null && load?.atl != null
  const form = hasLoad ? Math.round(load.ctl - load.atl) : null
  const usualWeek = hasLoad && load.ctl >= MIN_CTL_FOR_WEEK ? Math.round(load.ctl * 7) : null

  let bal = STEP_OF_KIND[scores.rec.kind] ?? 0
  while (bal > 0 && !fits(bal)) bal--
  let con = Math.max(0, bal - 1)
  while (con > 0 && !fits(con)) con--

  // Ambitious: one step harder, unless something says not to.
  let max = 4, capped = null
  if (readiness != null && readiness < SCORE_MEDIUM) {
    max = 1
    capped = `Readiness is in the red (${readiness}), so an easy spin is as far as it's worth going.`
  } else if (race && race.days <= 2) {
    max = bal
    capped = race.days === 0 ? `Race day (${race.name}): save it for the race.` : `${race.name} is in ${race.days} day${race.days === 1 ? '' : 's'}: nothing harder than the balanced day.`
  } else if (form != null && form <= DEEP_FORM) {
    max = bal
    capped = `Form is already ${form}: going harder than the balanced day only digs deeper.`
  } else if (usualWeek && load.last7Tss > usualWeek * HEAVY_WEEK) {
    max = bal
    capped = `${load.last7Tss} TSS in the last 7 days is well above your usual week (${usualWeek}), so this stays at the balanced day.`
  }
  let amb = Math.min(bal + 1, max)
  if (amb > 0 && !fits(amb)) {
    while (amb > 0 && !fits(amb)) amb--
    if (amb <= bal) capped = avail > 0 ? `Capped by your longest free window (${minutesText(avail)}).` : 'No free window today.'
  }

  const plannedInfo = planned ? plannedWorkout(planned) : null
  const plannedStep = plannedInfo?.kind ? STEP_OF_KIND[plannedInfo.kind] : null

  function option(role, step, why) {
    const t = template(step, base, avail)
    const usePlanned = step > 0 && plannedStep === step && plannedInfo.minutes != null && plannedInfo.minutes <= avail
    let name, info, workout = null
    if (usePlanned) {
      name = planned.name || 'Planned workout'
      info = plannedInfo
    } else if (step === 0) {
      name = t.name
      info = { minutes: 0, tss: 0, zones: [], kind: 'rest' }
    } else {
      const segs = workoutSegments(t.blocks)
      const totalMin = segs.reduce((s, g) => s + g.dur, 0)
      const tss = plannedTss(segs.map(g => ({ minutes: g.dur, ftpFraction: g.v })))
      workout = { type: 'bike', name: t.name, blocks: t.blocks, totalMin, tss }
      name = t.name
      info = plannedWorkout(workout)
    }
    const tomorrow = hasLoad ? stepLoad(load, (load.doneTss ?? 0) + (info.tss ?? 0)).tsb : null
    return {
      role, step, name, kind: info.kind ?? 'rest', minutes: info.minutes ?? 0, tss: info.tss ?? 0, zones: info.zones ?? [],
      why, capped: role === 'ambitious' ? capped : null, planned: usePlanned,
      tomorrowTsb: tomorrow == null ? null : Math.round(tomorrow), workout,
    }
  }

  const conWhy = con === bal ? 'Same as the advice: there is nothing easier than a day off.' : CONSERVATIVE_WHY[con]
  const ambWhy = amb === 1 || amb === 2 ? AMBITIOUS_WHY[amb] : amb === 0 ? 'No ride fits today.' : AMBITIOUS_WHY[`${base}${amb}`]
  return {
    options: [option('conservative', con, conWhy), option('balanced', bal, scores.rec.desc), option('ambitious', amb, ambWhy)],
    form,
    last7Tss: load?.last7Tss ?? null,
    usualWeek,
  }
}
