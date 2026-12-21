// "Where this leaves the plan" (CIQ-84): Monday to Sunday around the day shown, each day's
// session from the calendar (or, with nothing planned, what was ridden), done days ticked,
// the week's key session marked, and one line on next week. Pure; WeekStrip.jsx shows it.

import { addDays } from '../../../lib/pmc'
import { nextRace } from '../../../lib/races'
import { actualDay, KIND_LABEL } from '../../analytics/journal'
import { weekStart } from './recap'
import { plannedWorkout, minutesText } from './todayPlan'
import { asWorkout } from './planVariants'
import { weekTarget } from '../season/weekTarget'

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// A planned bike item's TSS: as saved, else from its blocks.
const itemTss = item => plannedWorkout(item).tss ?? (item.blocks?.length ? asWorkout('', item.blocks).tss : null)

// The planned bike workouts on a date, leaving out the one an earlier pick added.
const bikeItems = (workouts, date, skipId) => (workouts[date] ?? []).filter(i => i.type === 'bike' && i.id !== skipId)

// weekStrip({ workouts, rides, races, day, choice, seasonWeeks, trainingPlan }) →
//   { start, days: [{ date, dow, label, sub, kind, planned, done, missed, today, past, key, race }],
//     planned (any bike workout this week), doneTss, plannedTss | null (the sessions added up),
//     target: weekTarget() | null (the week's one target, CIQ-141), nextWeek: string, race: nextRace() | null }
// seasonWeeks: seasonPlan().weeks; trainingPlan: the active uploaded / built plan.
// workouts: { date: [items] }; rides: merged activities (date, moving_time_s, est_tss…);
// races: the season's races; day: the day shown; choice: that day's pick (its workout replaces
// the plan on the strip, and its label names the day).
// kind: rest / easy / endurance / hard / long, 'gym', 'race' or null (nothing to show).
export function weekStrip({ workouts = {}, rides = [], races = [], day, choice = null, seasonWeeks = [], trainingPlan = null }) {
  const start = weekStart(day)
  const skipId = choice?.workoutId ?? null
  const ridesOn = date => rides.filter(r => r.date === date)

  // Key sessions: the ones a training plan flags (CIQ-85), else the biggest planned session.
  let keyDate = null, keyTss = 0, plannedTss = 0, planned = false
  const flagged = new Set()
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i)
    for (const item of bikeItems(workouts, date, skipId)) {
      const tss = itemTss(item)
      planned = true
      plannedTss += tss ?? 0
      if (item.keySession) flagged.add(date)
      if ((tss ?? 0) > keyTss) { keyTss = tss; keyDate = date }
    }
  }
  const isKey = date => (flagged.size ? flagged.has(date) : date === keyDate)

  let doneTss = 0
  const days = DOW.map((dow, i) => {
    const date = addDays(start, i)
    const past = date < day, today = date === day
    const actual = past || today ? actualDay(ridesOn(date)) : null
    const done = Boolean(actual) && actual.kind !== 'rest'
    if (past || today) doneTss += ridesOn(date).reduce((s, r) => s + (r.est_tss || 0), 0)
    const race = races.find(r => r.date === date) ?? null
    const bikes = bikeItems(workouts, date, skipId)
    const gym = (workouts[date] ?? []).some(i => i.type === 'gym')
    const mobility = (workouts[date] ?? []).some(i => i.type === 'mobility')

    let label = null, sub = null, kind = null
    if (race) { label = race.name; kind = 'race' }
    else if (today && choice?.label) {
      label = choice.label
      kind = choice.kind ?? null
      sub = choice.minutes ? minutesText(choice.minutes) : null
    } else if (bikes.length) {
      const info = plannedWorkout(bikes[0])
      label = bikes[0].name || 'Planned ride'
      kind = info.kind
      sub = info.minutes ? minutesText(info.minutes) : null
    } else if (done) {
      label = KIND_LABEL[actual.kind]
      kind = actual.kind
      sub = minutesText(Math.round(actual.seconds / 60))
    } else if (gym) { label = 'Gym'; kind = 'gym' }
    else if (mobility) { label = 'Mobility'; kind = 'gym' } // PT and mobility (CIQ-214), drawn like gym
    else if (past || planned) { label = 'Rest'; kind = 'rest' }

    return {
      date, dow, label, sub, kind, today, past, race: Boolean(race),
      planned: bikes.length > 0, done, missed: past && bikes.length > 0 && !done,
      key: isKey(date),
    }
  })

  return {
    start, days, planned,
    doneTss: Math.round(doneTss),
    plannedTss: planned ? Math.round(plannedTss) : null,
    target: weekTarget({ monday: start, seasonWeeks, trainingPlan, plannedTss: planned ? plannedTss : null }),
    nextWeek: nextWeekLine(workouts, addDays(start, 7)),
    race: nextRace(races, day),
  }
}

// One line on next week's plan: sessions, planned TSS and the biggest one.
function nextWeekLine(workouts, start) {
  let count = 0, tss = 0, biggest = null, biggestTss = -1
  for (let i = 0; i < 7; i++) {
    for (const item of bikeItems(workouts, addDays(start, i))) {
      const t = itemTss(item) ?? 0
      count++
      tss += t
      if (t > biggestTss) { biggestTss = t; biggest = item }
    }
  }
  if (!count) return 'Nothing planned for next week yet.'
  const info = plannedWorkout(biggest)
  const big = `${biggest.name || 'Planned ride'}${info.minutes ? ` (${minutesText(info.minutes)})` : ''}`
  return `Next week: ${count} session${count === 1 ? '' : 's'}, ${Math.round(tss)} planned TSS; the biggest is ${big}.`
}
