// The Overview's recap (CIQ-77): what the rider did yesterday and how the week is going, as
// numbers plus one plain-language line each. Pure and rules-based (no AI); the card
// (RecapCard.jsx) loads the saved days and Whoop days and passes them in with the rides.

import { addDays, pmcSeries } from '../../../lib/pmc'
import { actualDay, buildJournal, KIND_LABEL } from '../../analytics/journal'

// Monday of the week `iso` falls in.
export function weekStart(iso) {
  const weekday = new Date(`${iso}T12:00:00`).getDay() // 0 = Sunday
  return addDays(iso, -((weekday + 6) % 7))
}

// The dates recap() needs saved days and Whoop days for: Monday of last week through `day`.
export const recapRange = day => ({ start: addDays(weekStart(day), -7), end: day })

export const hoursText = s => {
  const h = s / 3600
  return h >= 10 ? `${Math.round(h)} h` : `${Math.round(h * 10) / 10} h`
}
const durationText = s => (s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.round(s / 60)} min`)
const round = x => (x == null ? null : Math.round(x))
const mean = xs => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null)

// How rested the rider is, from form (TSB).
export function formLabel(tsb) {
  if (tsb == null) return null
  if (tsb <= -30) return 'deep fatigue'
  if (tsb <= -10) return 'carrying fatigue'
  if (tsb < 5) return 'balanced'
  return 'fresh'
}

function totals(rides) {
  return {
    seconds: rides.reduce((s, r) => s + (r.moving_time_s || 0), 0),
    tss: Math.round(rides.reduce((s, r) => s + (r.est_tss || 0), 0)),
    rides: rides.length,
    tssEstimated: rides.some(r => r.tss_estimated),
  }
}

const pctChange = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null)

function yesterdayLine(y, isToday) {
  const parts = []
  if (!y.rides.length) parts.push(y.actual.kind === 'rest' ? 'Rest day' : 'No rides')
  else parts.push(`${durationText(y.actual.seconds)} and ${y.actual.tss} TSS, ${KIND_LABEL[y.actual.kind].toLowerCase()}`)
  const what = y.picked ? 'your pick' : 'advised'
  if (y.adherence === 'followed') parts[0] += y.picked ? ', as picked' : ', as advised'
  else if (y.adherence === 'harder') parts[0] += `, harder than ${what} (${y.advice})`
  else if (y.adherence === 'easier') parts[0] += `, easier than ${what} (${y.advice})`
  if (y.recovery != null) parts.push(`recovery ${y.recovery}% ${isToday ? 'this morning' : 'the next morning'}`)
  return `${parts.join('; ')}.`
}

function weekLine(w) {
  if (!w.now.rides) {
    const form = w.tsb != null ? ` Form ${round(w.tsb)}, ${formLabel(w.tsb)}.` : ''
    return `No rides yet this week.${form}`
  }
  const vs = w.tssChangePct == null ? '' : w.tssChangePct === 0 ? ', level with last week' : `, ${Math.abs(w.tssChangePct)}% ${w.tssChangePct > 0 ? 'more' : 'less'} load than last week`
  const parts = [`${hoursText(w.now.seconds)} and ${w.now.tss} TSS so far${vs}`]
  if (w.tsb != null) parts.push(`form ${round(w.tsb)}, ${formLabel(w.tsb)}`)
  if (w.recovery.now != null) parts.push(`recovery averaging ${w.recovery.now}%`)
  return `${parts.join('; ')}.`
}

// recap({ rides, days, recoveries, day, liveRecovery }) →
//   { yesterday: { date, rides: [{ name, seconds, tss, tssEstimated, kind, intensityFactor, np, hr }], actual, advice,
//                  picked (the option picked, CIQ-79) | null, adherence, recovery, sleep, line },
//     week: { start, daysIn, now: totals, last: totals (the same weekdays last week),
//             tssChangePct, logged, followed, ctl, ctlChange, tsb, tsbChange,
//             recovery: { now, last }, line } }
// day: the day the Overview shows (today, or an earlier day); rides: merged activities with
// date / moving_time_s / est_tss; days: saved schedule days; recoveries: { date: Whoop day }.
// liveRecovery: today's live Whoop values, used for `day` when nothing is saved for it yet.
// isToday: false for an earlier day, so the line says 'the next morning' instead of 'this morning'.
export function recap({ rides = [], days = [], recoveries = {}, day, liveRecovery = null, isToday = true }) {
  const yDate = addDays(day, -1)
  const recov = { ...recoveries }
  if (!recov[day] && liveRecovery?.recovery != null) recov[day] = { recovery: liveRecovery.recovery, sleep: liveRecovery.sleep ?? null }

  const { start: lastStart } = recapRange(day)
  const rows = buildJournal({ days, recoveries: recov, rides, start: lastStart, end: day })
  const rowBy = Object.fromEntries(rows.map(r => [r.date, r]))

  // Yesterday: its rides, what was advised, and the recovery it led to this morning.
  const yRides = rides.filter(r => r.date === yDate)
  const yRow = rowBy[yDate]
  const yesterday = {
    date: yDate,
    rides: yRides.map(r => ({
      name: r.name, seconds: r.moving_time_s || 0, tss: Math.round(r.est_tss || 0), tssEstimated: Boolean(r.tss_estimated), kind: actualDay([r]).kind,
      // Measured power only: an estimated ride has no real IF or NP.
      intensityFactor: !r.tss_estimated && r.intensity_factor ? r.intensity_factor : null,
      np: !r.tss_estimated && r.normalized_power ? Math.round(r.normalized_power) : null,
      hr: r.heart_rate ? Math.round(r.heart_rate) : null,
    })),
    actual: actualDay(yRides),
    advice: yRow?.target?.label ?? null,     // the option picked, else the advice
    picked: yRow?.target?.option ?? null,
    adherence: yRow?.adherence ?? null,
    recovery: recov[day]?.recovery ?? null,
    sleep: recov[day]?.sleep ?? null,
  }
  yesterday.line = yesterdayLine(yesterday, isToday)

  // This week (Monday through `day`) against the same weekdays last week.
  const start = weekStart(day)
  const daysIn = Math.round((new Date(`${day}T12:00:00`) - new Date(`${start}T12:00:00`)) / 864e5) + 1
  const lastEnd = addDays(lastStart, daysIn - 1)
  const inRange = (a, b) => r => r.date >= a && r.date <= b
  const now = totals(rides.filter(inRange(start, day)))
  const last = totals(rides.filter(inRange(lastStart, lastEnd)))

  // Advice followed this week, days before `day` (the shown day isn't over).
  const loggedRows = rows.filter(r => r.date >= start && r.date < day && r.adherence)

  // Fitness and form now, and how they moved since the week began.
  const series = pmcSeries(rides, day)
  const at = date => series.find(p => p.date === date) ?? null
  const today = at(day)
  const before = at(addDays(start, -1))

  const recoveryIn = (a, b) => mean(Object.entries(recov).filter(([d]) => d >= a && d <= b).map(([, r]) => r.recovery).filter(v => v != null))

  const week = {
    start, daysIn, now, last,
    tssChangePct: pctChange(now.tss, last.tss),
    logged: loggedRows.length,
    followed: loggedRows.filter(r => r.adherence === 'followed').length,
    ctl: today?.ctl ?? null,
    ctlChange: today && before ? Math.round((today.ctl - before.ctl) * 10) / 10 : null,
    tsb: today?.tsb ?? null,
    tsbChange: today && before ? Math.round((today.tsb - before.tsb) * 10) / 10 : null,
    recovery: { now: recoveryIn(start, day), last: recoveryIn(lastStart, lastEnd) },
  }
  week.line = weekLine(week)
  return { yesterday, week }
}
