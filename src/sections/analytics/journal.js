// The readiness journal (CIQ-19): each day's readiness and recommendation next to what the
// rider actually did, and whether following the advice pays off. Pure functions: the
// screen (ReadinessJournal.jsx) loads the saved days, Whoop days and rides and passes them in.

import { isHardRide } from '../../lib/tss'
import { addDays } from '../../lib/pmc'
import { dayScores } from '../athlete/overview/readiness'
import { STATUS_LABEL } from '../athlete/overview/planAdjust'

export const JOURNAL_DAYS = 90

// How much training each kind of day is, so a ride can be compared with the advice.
export const KIND_LEVEL = { rest: 0, easy: 1, endurance: 2, hard: 3, long: 3 }
export const KIND_LABEL = { rest: 'Rest', easy: 'Easy', endurance: 'Endurance', hard: 'Hard', long: 'Long' }

// How each adherence result is shown (journal rows, Overview recap).
export const ADHERENCE_STYLE = {
  followed: { label: 'Followed', color: 'var(--color-good-text)',   bg: 'rgb(var(--rgb-good) / 0.12)' },
  easier:   { label: 'Easier',   color: 'var(--color-medium-text)', bg: 'rgb(var(--rgb-medium) / 0.14)' },
  harder:   { label: 'Harder',   color: 'var(--color-bad-text)',    bg: 'rgb(var(--rgb-bad) / 0.10)' },
}

const MIN_TRAINING_S = 20 * 60   // less than this in a day counts as rest
const LONG_DAY_S     = 2.5 * 3600
const EASY_IF        = 0.65      // below this a ride is easy; without power, under an hour is
const EASY_NO_POWER_S = 3600

// What a day's activities add up to: { kind, seconds, tss, tssEstimated, names }.
export function actualDay(rides = []) {
  const seconds = rides.reduce((s, r) => s + (r.moving_time_s || 0), 0)
  const tss = rides.reduce((s, r) => s + (r.est_tss || 0), 0)
  const summary = { seconds, tss, tssEstimated: rides.some(r => r.tss_estimated), names: rides.map(r => r.name).filter(Boolean) }
  if (seconds < MIN_TRAINING_S) return { ...summary, kind: 'rest' }
  if (rides.some(isHardRide)) return { ...summary, kind: 'hard' }
  if (seconds >= LONG_DAY_S) return { ...summary, kind: 'long' }
  const measured = rides.filter(r => !r.tss_estimated && r.intensity_factor != null)
  const easy = measured.length
    ? measured.every(r => r.intensity_factor < EASY_IF)
    : seconds < EASY_NO_POWER_S
  return { ...summary, kind: easy ? 'easy' : 'endurance' }
}

// 'followed' | 'easier' | 'harder', comparing what was done with what was advised.
export function adherence(recKind, actualKind) {
  const diff = KIND_LEVEL[actualKind] - KIND_LEVEL[recKind]
  return diff === 0 ? 'followed' : diff < 0 ? 'easier' : 'harder'
}

// The day's readiness as the Overview showed it: the snapshot it saved, or, for days logged
// before snapshots existed, recomputed from the saved inputs (this morning only: no training
// load or plan, CIQ-123).
function readinessFor(day, recovery) {
  if (day?.readiness) return { ...day.readiness, source: 'saved' }
  if (!day?.loggedAt) return null
  const scores = dayScores({
    wake: day.wake ?? recovery?.wakeTime ?? '06:00', bed: day.bed ?? '22:00',
    blocks: day.blocks, stress: day.stress, injury: day.injury, illness: day.illness,
    recovery: recovery?.recovery ?? null,
  })
  return {
    score: scores.readiness, partial: scores.partial, recovery: recovery?.recovery ?? null,
    external: scores.externalScore, availHours: scores.availHours,
    rec: { kind: scores.rec.kind, label: scores.rec.label }, source: 'recomputed',
  }
}

// What a day is judged against: the choice picked on the Overview (CIQ-79 / CIQ-83:
// easier / plan / pick / push / coach, or a pre-CIQ-83 conservative / balanced / ambitious),
// or the advice when nothing was picked. → { kind, label, option } | null
export function dayTarget(readiness, choice) {
  if (!readiness) return null
  if (choice?.kind) return { kind: choice.kind, label: choice.label, option: choice.option }
  return { kind: readiness.rec.kind, label: readiness.rec.label, option: null }
}

const short = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// The plan as written next to the plan as adjusted for time off (CIQ-182), by date:
// { date: { status: 'off' | 'easy' | 'steady' | null, label, changes: ['Threshold 4×8 → Easy spin'] } }
// timeOffPlan: adjustPlan() from the Athlete page (planAdjust.js).
export function planNotes(timeOffPlan) {
  if (!timeOffPlan) return {}
  const out = {}
  const at = d => (out[d] ??= { status: timeOffPlan.status[d] ?? null, label: STATUS_LABEL[timeOffPlan.status[d]] ?? null, changes: [] })
  Object.keys(timeOffPlan.status).forEach(at)
  for (const c of timeOffPlan.changes) {
    const name = c.item.name || 'Session'
    if (c.type === 'cleared') at(c.date).changes.push(`${name} cleared`)
    if (c.type === 'eased') at(c.date).changes.push(`${name} → ${c.eased.name}`)
    if (c.type === 'moved') { at(c.date).changes.push(`${name} moved to ${short(c.to)}`); at(c.to).changes.push(`${name} moved here from ${short(c.date)}`) }
    if (c.type === 'dropped') at(c.date).changes.push(`${name} dropped`)
  }
  return out
}

// One row per day from end back to start that has anything to show (a logged day, a ride or
// a Whoop recovery), newest first:
//   { date, readiness | null, target | null, timeOff | null, recovery | null, actual, adherence | null, nextRecovery | null }
// timeOff: planNotes() for the day; a day off is judged against rest unless something was picked.
// target: dayTarget(), what adherence compares with. nextRecovery is the following morning's
// Whoop recovery, the outcome of the day's choice.
// days: saved schedule days; recoveries: { date: Whoop day }; rides: activities (merged).
export function buildJournal({ days = [], recoveries = {}, rides = [], start, end, timeOffPlan = null }) {
  const plan = planNotes(timeOffPlan)
  const dayBy = Object.fromEntries(days.map(d => [d.date, d]))
  const ridesBy = {}
  for (const r of rides) if (r.date >= start && r.date <= end) (ridesBy[r.date] ??= []).push(r)
  const rows = []
  for (let date = end; date >= start; date = addDays(date, -1)) {
    const recovery = recoveries[date] ?? null
    const readiness = readinessFor(dayBy[date], recovery)
    const actual = actualDay(ridesBy[date])
    if (!readiness && !recovery && !ridesBy[date] && !plan[date]) continue
    const timeOff = plan[date] ?? null
    let target = dayTarget(readiness, dayBy[date]?.choice)
    if (readiness && timeOff?.status === 'off' && !target?.option) target = { kind: 'rest', label: 'Time off', option: null }
    rows.push({
      date, readiness, target, timeOff, recovery: recovery?.recovery ?? null, actual,
      adherence: target ? adherence(target.kind, actual.kind) : null,
      nextRecovery: recoveries[addDays(date, 1)]?.recovery ?? null,
    })
  }
  return rows
}

const mean = xs => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null)

// Adherence and outcome over the journal's logged days. Today is left out of the counts:
// the day isn't over, so what was done is still changing.
//   { logged, followed, easier, harder, followedPct, avgReadiness,
//     nextRecovery: { followed, easier, harder } (mean next-morning recovery, null if none),
//     outcomeDays: days with a next-morning recovery }
export function journalStats(rows, today) {
  const logged = rows.filter(r => r.adherence && r.date !== today)
  const by = k => logged.filter(r => r.adherence === k)
  const next = k => mean(by(k).map(r => r.nextRecovery).filter(v => v != null))
  return {
    logged: logged.length,
    followed: by('followed').length,
    easier: by('easier').length,
    harder: by('harder').length,
    followedPct: logged.length ? Math.round((by('followed').length / logged.length) * 100) : null,
    avgReadiness: mean(logged.map(r => r.readiness.score)),
    nextRecovery: { followed: next('followed'), easier: next('easier'), harder: next('harder') },
    outcomeDays: logged.filter(r => r.nextRecovery != null).length,
  }
}
