// One day's scores and choices, shared by the day's detail (DayOverview) and the today bar
// (CIQ-241), so both offer the same Easier / Plan says / Push yourself. Pure.
import { scoreDay } from './readiness'
import { todayOptions } from './todayOptions'
import { nextRace } from '../../../lib/races'
import { choiceLimit } from './planAdjust'

// day: the saved day; whoop: internalHealth(); context: readinessContext(); dayItems: the
// day's calendar items (time off already applied); week: weekStrip() (today);
// timeOff: useTimeOff(). → { wake, bed, scores, plannedItem, race, offStatus, options }
export function dayChoices({ day, whoop, readOnly = false, context = null, dayItems = [], races = [], forecasts = null, week = null, timeOff = null }) {
  const { wake, bed, scores } = scoreDay(day, whoop, readOnly, context ?? {})
  // The planned bike workout: not the one an earlier pick added; else a plan's Rest day (CIQ-222).
  const plannedItem = dayItems.find(i => i.type === 'bike' && i.id !== day.choice?.workoutId)
    ?? dayItems.find(i => i.type === 'rest') ?? null
  // Today's next race carries its projected race-day form (CIQ-142); a past day's doesn't.
  const next = nextRace(races, day.date)
  const race = next && !readOnly && forecasts?.[next.id] ? { ...next, forecast: forecasts[next.id] } : next
  // Time off (CIQ-182): no choices on a day off; easing back caps them.
  const offStatus = timeOff?.plan.status[day.date] ?? null
  const options = readOnly || offStatus === 'off' ? null
    : todayOptions({ scores, load: context?.load ?? null, planned: plannedItem, race, week, limit: choiceLimit(offStatus) })
  return { wake, bed, scores, plannedItem, race, offStatus, options }
}

// The workout an earlier pick added, while it's still on the calendar.
export const addedWorkoutId = (day, dayItems) =>
  (day.choice?.workoutId && dayItems.some(i => i.id === day.choice.workoutId) ? day.choice.workoutId : null)

// "Do this": swap the earlier pick's workout for this one (rest and planned options add
// nothing), then save the pick with the day. A failed save stops here; the page shows why.
// Resolves true once saved.
export async function pickOption({ day, dayItems, option, save, onAddWorkout, onRemoveWorkout, now = new Date() }) {
  const addedId = addedWorkoutId(day, dayItems)
  if (addedId && !(await onRemoveWorkout(day.date, addedId))) return false
  let workoutId = null
  if (option.workout) {
    const added = await onAddWorkout(day.date, option.workout)
    if (!added) return false
    workoutId = added.id
  }
  await save({ choice: { option: option.role, kind: option.kind, label: option.name, minutes: option.minutes, tss: option.tss, zones: option.zones, workoutId, at: now.toISOString() } })
  return true
}

// Undo a pick: its workout off the calendar, then no choice saved.
export async function undoPickOption({ day, dayItems, save, onRemoveWorkout }) {
  const addedId = addedWorkoutId(day, dayItems)
  if (addedId && !(await onRemoveWorkout(day.date, addedId))) return false
  await save({ choice: null })
  return true
}
