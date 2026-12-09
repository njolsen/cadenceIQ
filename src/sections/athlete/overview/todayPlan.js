// The Overview's Today's plan (CIQ-78): what's on the calendar for the day, and whether a
// planned workout fits the day's free time and its readiness. Pure; TodayPlanCard.jsx shows it.

import { HARD_RIDE_IF } from '../../../lib/tss'
import { nextRace } from '../../../lib/races'
import { workoutSegments, zoneName } from '../calendar/workout-builder/workoutMath'
import { KIND_LEVEL } from '../../analytics/journal'

const LONG_MIN = 150         // same as the journal's long day (2.5 h)
const EASY_IF = 0.65         // same as the journal's easy ride
const THRESHOLD = 0.88       // Z4 and up in the builder's zones
const HARD_MIN_AT_THRESHOLD = 10
const ZONE_MIN = 5           // a zone counts in the summary from this many minutes
const ZONES = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5+']

export const minutesText = m => {
  const h = Math.floor(m / 60), r = Math.round(m % 60)
  return h ? (r ? `${h}h ${String(r).padStart(2, '0')}m` : `${h}h`) : `${r} min`
}

// A planned bike workout → { minutes, tss, zones: ['Z2', 'Z4'], kind } (kind on the journal's
// scale: easy / endurance / hard / long). Hard = 10+ min at threshold or an IF of 0.84+.
export function plannedWorkout(item) {
  const segs = workoutSegments(item.blocks)
  const minutes = Number(item.totalMin) || segs.reduce((s, g) => s + g.dur, 0)
  const tss = Number.isFinite(Number(item.tss)) && item.tss != null ? Math.round(Number(item.tss)) : null
  const byZone = {}
  for (const g of segs) byZone[zoneName(g.v)] = (byZone[zoneName(g.v)] || 0) + g.dur
  const zones = ZONES.filter(z => (byZone[z] || 0) >= ZONE_MIN)
  const atThreshold = segs.filter(g => g.v >= THRESHOLD).reduce((s, g) => s + g.dur, 0)
  const intensity = tss && minutes ? Math.sqrt(tss / (minutes / 60) / 100) : null
  let kind = null
  if (minutes) {
    if (atThreshold >= HARD_MIN_AT_THRESHOLD || (intensity != null && intensity >= HARD_RIDE_IF)) kind = 'hard'
    else if (minutes >= LONG_MIN) kind = 'long'
    else if (intensity != null && intensity < EASY_IF) kind = 'easy'
    else kind = 'endurance'
  }
  return { minutes: minutes || null, tss, zones, kind }
}

// todayPlan({ items, races, day, check }) →
//   { items: [{ id, type: 'bike' | 'gym' | 'plan' | 'race', name, minutes, tss, zones, kind,
//               priority, flags: [{ kind: 'fit' | 'hard', text }] }],
//     window: the day's best free window { start, end, duration (h) } | null,
//     nextRace: { name, priority, date, days } | null (an upcoming race, not one on `day`) }
// items: the day's calendar items (workouts[day]); races: the season's races.
// check: { windows, readiness, rec } from dayScores() to flag a workout that doesn't fit the
// best window or is harder than today's advice; leave it out for a day that isn't checked.
// The readiness check only runs once the day is logged (readiness isn't null).
export function todayPlan({ items = [], races = [], day, check = null }) {
  const window = check?.windows?.[0] ?? null
  const out = []
  for (const r of races.filter(r => r.date === day)) {
    out.push({ id: `race-${r.id ?? r.name}`, type: 'race', name: r.name, priority: r.priority ?? null, minutes: null, tss: null, zones: [], kind: null, flags: [] })
  }
  for (const item of items) {
    if (item.type === 'event') continue // races come from the season (above)
    const base = { id: item.id, type: item.type, name: item.name, minutes: null, tss: null, zones: [], kind: null, priority: null, flags: [] }
    if (item.type === 'bike') Object.assign(base, plannedWorkout(item))
    if (item.type === 'gym') base.minutes = Number(item.duration) || null
    if (check && base.minutes && (item.type === 'bike' || item.type === 'gym')) {
      const free = Math.round((window?.duration ?? 0) * 60)
      if (base.minutes > free) {
        base.flags.push({ kind: 'fit', text: free ? `Doesn't fit: ${minutesText(base.minutes)} planned, longest free window ${minutesText(free)}` : `No free window today for ${minutesText(base.minutes)}` })
      }
    }
    if (check?.readiness != null && check.rec && base.kind && KIND_LEVEL[base.kind] > KIND_LEVEL[check.rec.kind]) {
      base.flags.push({ kind: 'hard', text: `Harder than today's readiness supports (advice: ${check.rec.label})` })
    }
    out.push(base)
  }
  const upcoming = nextRace(races.filter(r => r.date > day), day)
  return { items: out, window, nextRace: upcoming }
}
