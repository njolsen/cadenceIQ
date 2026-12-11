// A planned workout on the journal's scale (CIQ-78): time, TSS, zones and kind, shared by
// today's choices, the story and the week strip. (The Today's plan card retired in CIQ-84.)

import { HARD_RIDE_IF } from '../../../lib/tss'
import { workoutSegments, zoneName } from '../calendar/workout-builder/workoutMath'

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
