import { dayPlan } from './planCompletion.js'
import { toIsoDate } from '../../../lib/dates'

// Moving planned items and clearing a week on the calendar (CIQ-223).

// What Clear week may remove: planned training only. Races ('event') and life events
// ('plan') stay, and rides aren't items at all.
const TRAINING = ['bike', 'gym', 'mobility', 'rest']

// The seven dates (Monday first) of the week that holds `dateStr`.
export function weekDates(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const monday = d - ((new Date(y, m - 1, d).getDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, i) => toIsoDate(new Date(y, m - 1, monday + i)))
}

// → ids of the day's items that are done: ridden from the plan, or ticked off.
export function doneIds(planned, rides, { past }) {
  const day = dayPlan(planned, rides, { past })
  return planned.filter(w => w.done || day.done[w.id]?.rides.length > 0).map(w => w.id)
}

// → the week's planned training that isn't done: [{ date, id, label }], in day order.
export function clearableItems(dates, items, activityByDate, today) {
  return dates.flatMap(date => {
    const planned = items[date] ?? []
    const done = new Set(doneIds(planned, activityByDate[date] ?? [], { past: date < today }))
    return planned
      .filter(w => TRAINING.includes(w.type) && !done.has(w.id))
      .map(w => ({ date, id: w.id, label: itemLabel(w) }))
  })
}

export function itemLabel(w) {
  return w.name || { gym: 'Gym', mobility: 'PT and mobility', event: 'Event', plan: 'Life Event', rest: 'Rest day' }[w.type] || 'Ride'
}
