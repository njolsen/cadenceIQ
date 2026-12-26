// Where the rider is in their training plan (CIQ-85). Pure; the calendar's plan bar reads it
// (and later the Overview).
import { addDays } from '../../../lib/pmc'
import { plannedTss } from '../../../lib/tss'
import { workoutSegments } from './workout-builder/workoutMath'
import { ridesFor } from './planCompletion.js'

const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)

// A planned item's TSS: as saved, else from its builder blocks (the same scoring as the
// workout builder), else null.
export function sessionTss(item) {
  if (item.tss != null && Number.isFinite(Number(item.tss))) return Math.round(Number(item.tss))
  const segs = workoutSegments(item.blocks)
  return segs.length ? Math.round(plannedTss(segs.map(g => ({ minutes: g.dur, ftpFraction: g.v })))) : null
}

// planProgress({ plan, workouts, rides, day }) →
//   { status: 'upcoming' | 'active' | 'finished', week (1-based, clamped to 1..weeksCount),
//     weeksCount, weekStart, weekEnd, phase: { name, focus, startWeek, endWeek } | null,
//     tssDone (rides in the plan week through `day`), tssTarget (the week's target, else the
//     sum of its planned sessions, else null), nextKey: { date, name, days } | null,
//     startsIn (days, when upcoming) }
// plan: plansApi shape; workouts: { date: [items] } (sessions carry planId / keySession);
// rides: merged activities (date, est_tss).
// Plan weeks run from the plan's start date in 7-day steps, whatever weekday it starts on.
export function planProgress({ plan, workouts = {}, rides = [], day }) {
  const offset = daysBetween(plan.startDate, day)
  const rawWeek = Math.floor(offset / 7) + 1
  const status = offset < 0 ? 'upcoming' : rawWeek > plan.weeksCount ? 'finished' : 'active'
  const week = Math.min(Math.max(rawWeek, 1), plan.weeksCount)
  const weekStart = addDays(plan.startDate, (week - 1) * 7)
  const weekEnd = addDays(weekStart, 6)

  const phase = (plan.phases ?? []).find(p => week >= p.startWeek && week <= p.endWeek) ?? null

  const tssDone = status === 'active'
    ? Math.round(rides.filter(r => r.date >= weekStart && r.date <= day).reduce((s, r) => s + (r.est_tss || 0), 0))
    : 0

  // The week's sessions from this plan.
  const sessions = []
  for (const [date, items] of Object.entries(workouts)) {
    for (const item of items) if (item.planId === plan.id) sessions.push({ date, item })
  }
  const inWeek = sessions.filter(s => s.date >= weekStart && s.date <= weekEnd)
  const target = (plan.weeks ?? []).find(w => w.week === week)?.tssTarget
  let tssTarget = Number.isFinite(Number(target)) && target != null ? Math.round(Number(target)) : null
  if (tssTarget == null && inWeek.length) {
    const tsses = inWeek.map(s => sessionTss(s.item)).filter(t => t != null)
    tssTarget = tsses.length ? tsses.reduce((a, b) => a + b, 0) : null
  }

  // The next key session from today on (today's counts).
  const key = sessions
    .filter(s => s.item.keySession && s.date >= day)
    .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
  const nextKey = key ? { date: key.date, name: key.item.name || 'Key session', days: daysBetween(day, key.date) } : null

  return {
    status, week, weeksCount: plan.weeksCount, weekStart, weekEnd, phase, tssDone, tssTarget, nextKey,
    startsIn: status === 'upcoming' ? -offset : null,
  }
}

// Removing the plan (CIQ-85, CIQ-213): its sessions from `from` on are deleted, earlier ones
// stay. That's today, unless one of today's plan sessions has been ridden (planCompletion's
// rides): then tomorrow, so nothing completed is deleted.
// → { from, upcoming: sessions that go, kept: sessions before `from` that stay }
export function planRemoval({ plan, workouts = {}, activityByDate = {}, today }) {
  const ofPlan = items => (items ?? []).filter(w => w.planId === plan.id && w.type !== 'rest') // rest days go too, but aren't sessions
  const todays = workouts[today] ?? []
  const riddenToday = ofPlan(todays).some(w => ridesFor(w, activityByDate[today] ?? [], todays).length > 0)
  const from = riddenToday ? addDays(today, 1) : today
  let upcoming = 0
  let kept = 0
  for (const [d, items] of Object.entries(workouts)) {
    const n = ofPlan(items).length
    if (d >= from) upcoming += n
    else kept += n
  }
  return { from, upcoming, kept }
}
