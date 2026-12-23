// This week's stage (CIQ-237): the week drawn like a race stage profile, one column per day.
// Peaks are the work, valleys where it sinks in. Pure; StageWeek.jsx draws it.

import { workoutSegments } from '../calendar/workout-builder/workoutMath'
import { actualDay } from '../../analytics/journal'
import { plannedWorkout, minutesText } from './todayPlan'
import { asWorkout } from './planVariants'

// Coggan's zones as shares of FTP (lib/powerZones.js): the top of Z1 … Z6; above is Z7.
export const ZONE_TOPS = [0.55, 0.75, 0.90, 1.05, 1.20, 1.50]
// A zone is a session's main zone once it holds this many minutes (the hardest such zone wins).
export const MAIN_ZONE_MIN = 5
// A day is drawn as absorbing the work when it follows a hard day at no more than this share
// of that day's load (a rest day always does).
export const ABSORB_SHARE = 0.5
// The legend: what each zone colour means on the stage (zones 5 to 7 share one entry).
export const STAGE_LEGEND = [
  { zone: 1, label: 'Recovery' }, { zone: 2, label: 'Endurance' }, { zone: 3, label: 'Tempo' },
  { zone: 4, label: 'Threshold' }, { zone: 5, label: 'VO2/Anaerobic' },
]

// A share of FTP (or a ride's IF) → zone 1–7.
export function zoneOf(v) {
  const i = ZONE_TOPS.findIndex(top => v <= top)
  return i === -1 ? 7 : i + 1
}

// A planned bike workout's main zone: the hardest zone it spends MAIN_ZONE_MIN+ minutes in,
// else the zone it spends most time in; null without blocks.
export function plannedZone(item) {
  const segs = workoutSegments(item?.blocks)
  if (!segs.length) return null
  const byZone = {}
  for (const g of segs) byZone[zoneOf(g.v)] = (byZone[zoneOf(g.v)] || 0) + g.dur
  const zones = Object.keys(byZone).map(Number)
  const held = zones.filter(z => byZone[z] >= MAIN_ZONE_MIN)
  return held.length ? Math.max(...held) : zones.sort((a, b) => byZone[b] - byZone[a])[0]
}

// A ridden day's zone: from its intensity factor when measured, else from what kind of day it
// was (actualDay()): easy Z1, endurance and long Z2, hard Z4.
export function riddenZone(rides) {
  const measured = rides.filter(r => !r.tss_estimated && r.intensity_factor != null)
  if (measured.length) {
    const secs = measured.reduce((s, r) => s + (r.moving_time_s || 0), 0) || 1
    return zoneOf(measured.reduce((s, r) => s + r.intensity_factor * (r.moving_time_s || 0), 0) / secs)
  }
  const kind = actualDay(rides).kind
  return kind === 'rest' ? null : kind === 'easy' ? 1 : kind === 'hard' ? 4 : 2
}

const itemTss = item => plannedWorkout(item).tss ?? (item.blocks?.length ? asWorkout('', item.blocks).tss : null)

// stageWeek({ strip, workouts, rides, day, ftp }) → { days, header, plan, byTss, namesTss, dayOfWeek }
// namesTss: the header shows TSS, so Details explains it.
// strip: weekStrip() for the week holding day; workouts: { date: [items] }; rides: merged rides.
// Each day: { date, dow, today, past, session, time, done, planned, unplanned, zone, load, role }.
//   load: TSS (minutes without an FTP), the ride's when ridden, else the plan's; 0 = flat.
//   done: ridden (solid); planned: from the plan (lighter until ridden); unplanned: ridden with
//   nothing planned (solid, its own zone); role: 'key' (the plan's key session) | 'absorb' | null.
// Without a plan, only the days ridden are drawn (plan: false).
export function stageWeek({ strip, workouts = {}, rides = [], day, ftp = null }) {
  const byTss = Number(ftp) > 0
  const plan = Boolean(strip.planned)
  const days = strip.days.map(d => {
    const items = (workouts[d.date] ?? []).filter(i => i.type === 'bike')
    const ridden = d.past || d.today ? rides.filter(r => r.date === d.date) : []
    const actual = ridden.length ? actualDay(ridden) : null
    const done = Boolean(actual) && actual.kind !== 'rest'
    const item = items[0] ?? null
    const plannedLoad = items.reduce((s, i) => s + ((byTss ? itemTss(i) : plannedWorkout(i).minutes) ?? 0), 0)
    const riddenLoad = done ? (byTss ? actual.tss : actual.seconds / 60) : 0
    const zone = done ? (item ? plannedZone(item) ?? riddenZone(ridden) : riddenZone(ridden)) : item ? plannedZone(item) ?? 2 : null
    const load = done ? riddenLoad : !d.past && item ? plannedLoad : 0
    const minutes = done ? actual.seconds / 60 : item ? plannedWorkout(item).minutes : null
    return {
      date: d.date, dow: d.dow, today: Boolean(d.today), past: Boolean(d.past),
      session: d.race ? d.label : done && !item ? d.label : item ? item.name || 'Planned ride' : d.kind === 'gym' ? d.label : (d.past && rides.length) || plan ? 'Rest' : null,
      time: minutes ? minutesText(Math.round(minutes)) : null,
      done, planned: Boolean(item), unplanned: done && !item,
      zone: load > 0 ? zone : null, load: Math.round(load), key: Boolean(d.key && item), role: null,
    }
  })
  // KEY over the plan's key sessions; ABSORB over a rest or much easier day after a hard one.
  const hard = d => d.key || (d.zone ?? 0) >= 4
  days.forEach((d, i) => {
    const prev = days[i - 1]
    if (d.key) d.role = 'key'
    else if (prev && hard(prev) && prev.load > 0 && d.load <= prev.load * ABSORB_SHARE && (plan || d.past || d.today)) d.role = 'absorb'
  })
  const doneLoad = days.reduce((s, d) => s + (d.done ? d.load : 0), 0)
  const plannedLoad = days.reduce((s, d) => s + (d.done ? d.load : d.planned && !d.past ? d.load : 0), 0)
  const dayOfWeek = days.findIndex(d => d.date === day) + 1
  // Nothing ridden and nothing planned: no amount, just the day (CIQ-242).
  const shown = plan || doneLoad > 0
  const amount = !shown ? null : byTss
    ? `${Math.round(doneLoad)}${plan ? ` of ${Math.round(plannedLoad)}` : ''} TSS`
    : `${minutesText(Math.round(doneLoad))}${plan ? ` of ${minutesText(Math.round(plannedLoad))}` : ''}`
  const header = [amount, dayOfWeek ? `day ${dayOfWeek} of 7` : null].filter(Boolean).join(' · ')
  return { days, plan, byTss, namesTss: Boolean(amount && byTss), dayOfWeek, header }
}

// The stage's Details: what KEY and ABSORB mean (when shown), any missed session, next week.
export const TSS_LINE = "TSS is a ride's training load: an hour as hard as you can hold, at your FTP, is 100."
export function stageDetails(stage, strip) {
  const keys = stage.days.filter(d => d.role === 'key').map(d => d.dow)
  const absorb = stage.days.filter(d => d.role === 'absorb').map(d => d.dow)
  const missed = stage.days.filter(d => d.past && d.planned && !d.done).map(d => d.dow)
  return [
    ...(keys.length ? [`Key sessions: ${keys.join(', ')}. These carry the week's work.`] : []),
    ...(absorb.length ? [`${absorb.join(', ')}: lighter, after a hard day, so the work sinks in.`] : []),
    ...(missed.length ? [`Missed: ${missed.join(', ')}.`] : []),
    ...(stage.plan && strip?.nextWeek ? [strip.nextWeek] : []),
    // The header names TSS, so Details says what it is (CIQ-242).
    ...(stage.namesTss ? [TSS_LINE] : []),
  ]
}
