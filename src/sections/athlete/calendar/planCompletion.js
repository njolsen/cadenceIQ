import { plannedWorkout } from '../overview/todayPlan'

// Did the rider ride a planned bike workout as planned (CIQ-210)? Compares the ride with the
// plan: TSS when both have it, else time. How close counts both ways, so half the work and
// half again too much both read 50%. At least TO_PLAN is to plan, SOME partly, below that off
// plan; a past day with nothing ridden is missed.
export const COMPLETION = {
  TO_PLAN: 0.85,
  SOME: 0.55,
  // Intensity moves far less than time or TSS, so it has its own, tighter bands.
  INTENSITY_MET: 0.93,
  INTENSITY_SOME: 0.85,
}

// The status colour each level is drawn in (good / medium / bad tokens).
export const COMPLETION_TONE = { plan: 'good', some: 'medium', more: 'medium', off: 'bad', missed: 'bad' }

// 'more' (CIQ-292): well over the plan is a heads-up, not a failure.
export const COMPLETION_LABEL = { plan: 'To plan', some: 'Partly', more: 'Over plan', off: 'Off plan', missed: 'Missed' }

const cycling = r => r && (r.sport === 'cycling' || r.sport_type === 'virtual_ride' || /ride|cycl/i.test(r.sport_type ?? ''))

// The rides that count for this workout: the ones ridden from it in the ride view (workout_id),
// else, when it's the day's only planned bike workout, the day's cycling rides that weren't
// ridden from another workout.
export function ridesFor(workout, dayRides = [], dayWorkouts = []) {
  const linked = dayRides.filter(r => r.workout_id === workout.id)
  if (linked.length) return linked
  const bikes = dayWorkouts.filter(w => w.type === 'bike')
  if (bikes.length !== 1 || bikes[0].id !== workout.id) return []
  return dayRides.filter(r => cycling(r) && !r.workout_id)
}

// → null (nothing to say yet: not a bike workout, today or later with no ride), or
//   { level: 'plan' | 'some' | 'more' | 'off' | 'missed', ratio, closeness, by: 'tss' | 'time', done, planned }.
export function planCompletion(workout, { dayRides = [], dayWorkouts = [], past = false } = {}) {
  if (workout?.type !== 'bike') return null
  const rides = ridesFor(workout, dayRides, dayWorkouts)
  const plan = plannedWorkout(workout)
  if (!rides.length) return past && (plan.tss || plan.minutes) ? { level: 'missed', ratio: 0, closeness: 0, by: null, done: 0, planned: null } : null
  const tss = rides.reduce((s, r) => s + (Number(r.est_tss) || 0), 0)
  const minutes = rides.reduce((s, r) => s + (Number(r.moving_time_s) || 0), 0) / 60
  const byTss = plan.tss > 0 && tss > 0
  if (!byTss && !(plan.minutes > 0)) return null
  const done = byTss ? Math.round(tss) : Math.round(minutes)
  const planned = byTss ? plan.tss : Math.round(plan.minutes)
  const ratio = done / planned
  const closeness = Math.max(0, 1 - Math.abs(1 - ratio))
  const level = closeness >= COMPLETION.TO_PLAN ? 'plan' : closeness >= COMPLETION.SOME ? 'some' : ratio > 1 ? 'more' : 'off'
  return { level, ratio, closeness, by: byTss ? 'tss' : 'time', done, planned }
}

const intensity = (tss, minutes) => (tss > 0 && minutes > 0 ? Math.sqrt(tss / (minutes / 60) / 100) : null)

// Where the plan was met and where it wasn't (CIQ-337): time, TSS and intensity, each planned
// against ridden. result: 'met' | 'under' | 'over'; tone = the status colour. A measure the plan
// or the ride doesn't have is left out.
export function planChecks(workout, rides = []) {
  if (workout?.type !== 'bike' || !rides.length) return []
  const plan = plannedWorkout(workout)
  const tss = rides.reduce((s, r) => s + (Number(r.est_tss) || 0), 0)
  const minutes = rides.reduce((s, r) => s + (Number(r.moving_time_s) || 0), 0) / 60
  const check = (key, label, planned, done, met = COMPLETION.TO_PLAN, some = COMPLETION.SOME) => {
    if (!(planned > 0) || !(done > 0)) return null
    const ratio = done / planned
    const closeness = 1 - Math.abs(1 - ratio)
    const result = closeness >= met ? 'met' : ratio > 1 ? 'over' : 'under'
    const tone = result === 'met' ? 'good' : closeness >= some || result === 'over' ? 'medium' : 'bad'
    return { key, label, planned, done, ratio, result, tone }
  }
  return [
    check('time', 'Time', plan.minutes && Math.round(plan.minutes), Math.round(minutes)),
    check('tss', 'TSS', plan.tss, Math.round(tss)),
    check('intensity', 'Intensity', intensity(plan.tss, plan.minutes), intensity(tss, minutes), COMPLETION.INTENSITY_MET, COMPLETION.INTENSITY_SOME),
  ].filter(Boolean)
}

export const RESULT_LABEL = { met: 'Met', under: 'Under', over: 'Over' }

// A check's value as written: time '4h 00m', TSS '187', intensity 'IF 0.68'.
export function checkValue(key, v) {
  if (key === 'time') return v >= 60 ? `${Math.floor(v / 60)}h ${String(v % 60).padStart(2, '0')}m` : `${v}m`
  return key === 'intensity' ? v.toFixed(2) : String(Math.round(v))
}

// 'Rode 78 of 79 planned TSS: 99% of plan.'
export function completionText(c) {
  if (!c) return ''
  if (c.level === 'missed') return 'Not ridden.'
  const unit = c.by === 'tss' ? 'planned TSS' : 'planned minutes'
  return `Rode ${c.done} of ${c.planned} ${unit}: ${Math.round(c.ratio * 100)}% of plan.`
}

// A day on the calendar as single items (CIQ-210): each planned bike workout with the rides that
// count for it and how it went, and the rides no planned workout claimed (shown on their own).
// → { done: { workoutId: { completion, rides } }, loose: rides }
export function dayPlan(dayWorkouts = [], dayRides = [], { past = false } = {}) {
  const done = {}
  const claimed = new Set()
  for (const w of dayWorkouts) {
    const completion = planCompletion(w, { dayRides, dayWorkouts, past })
    if (!completion) continue
    const rides = completion.level === 'missed' ? [] : ridesFor(w, dayRides, dayWorkouts)
    rides.forEach(r => claimed.add(r))
    done[w.id] = { completion, rides }
  }
  return { done, loose: dayRides.filter(r => !claimed.has(r)) }
}
