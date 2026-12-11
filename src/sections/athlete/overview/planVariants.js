// Versions of today's planned workout (CIQ-83): a bigger one for "Push yourself" and a
// lighter or shorter one for the coach's take. Pure; each returns builder blocks in the shape
// WorkoutBuilder saves, or null when the plan has nothing to change in that direction.

import { plannedTss } from '../../../lib/tss'
import { workoutSegments } from '../calendar/workout-builder/workoutMath'

const MIN_SETS = 2      // the coach never trims intervals below this
const PUSH_EXTRA_MIN = 30

let seq = 0
const copy = blocks => (blocks ?? []).map(b => ({ ...b, id: `var-${++seq}` }))

// The plan's main interval block: the most minutes of work. → index | -1
function mainIntervals(blocks) {
  let best = -1, most = 0
  blocks.forEach((b, i) => {
    if (b.type !== 'hard_easy') return
    const work = (Number(b.sets) || 0) * (Number(b.workMin) || 0)
    if (work > most) { most = work; best = i }
  })
  return best
}

// The longest steady block (the builder's 'recovery' type, any intensity). → index | -1
function longestSteady(blocks) {
  let best = -1, most = 0
  blocks.forEach((b, i) => {
    if (b.type === 'recovery' && (Number(b.durationMin) || 0) > most) { most = Number(b.durationMin); best = i }
  })
  return best
}

// Builder blocks → a workout to add to the calendar: { type, name, blocks, totalMin, tss }.
export function asWorkout(name, blocks) {
  const segs = workoutSegments(blocks)
  const totalMin = Math.round(segs.reduce((s, g) => s + g.dur, 0))
  const tss = plannedTss(segs.map(g => ({ minutes: g.dur, ftpFraction: g.v })))
  return { type: 'bike', name, blocks, totalMin, tss }
}

const minutesOf = blocks => workoutSegments(blocks).reduce((s, g) => s + g.dur, 0)
const intervalName = b => `${b.sets}×${b.workMin}`

// The plan made bigger, within `avail` minutes: one more set on the main intervals, or
// 30 more minutes on the longest steady block. → { name, blocks, change } | null
export function biggerPlan(plan, avail) {
  const blocks = copy(plan.blocks)
  const name = plan.name || 'Planned workout'
  const i = mainIntervals(blocks)
  if (i >= 0) {
    const b = blocks[i]
    blocks[i] = { ...b, sets: b.sets + 1 }
    if (minutesOf(blocks) <= avail) return { name: `${name} + 1 set`, blocks, change: `${intervalName(blocks[i])} instead of ${intervalName(b)}` }
    return null
  }
  const s = longestSteady(blocks)
  if (s >= 0) {
    blocks[s] = { ...blocks[s], durationMin: blocks[s].durationMin + PUSH_EXTRA_MIN }
    if (minutesOf(blocks) <= avail) return { name: `${name}, ${PUSH_EXTRA_MIN} min longer`, blocks, change: `${PUSH_EXTRA_MIN} more minutes of steady riding` }
  }
  return null
}

// The plan trimmed: `lighter` drops about a third of the main intervals' sets (never below
// 2), and either way it is cut to fit `avail` minutes, sets first, then the longest steady
// block. → { name, blocks, change } | null (nothing to trim, or it still doesn't fit).
export function trimmedPlan(plan, avail, { lighter = false } = {}) {
  const blocks = copy(plan.blocks)
  const name = plan.name || 'Planned workout'
  const i = mainIntervals(blocks)
  const before = i >= 0 ? blocks[i] : null
  if (lighter) {
    if (!before || before.sets <= MIN_SETS) return null
    blocks[i] = { ...before, sets: Math.max(MIN_SETS, Math.round(before.sets * 2 / 3)) }
  }
  while (i >= 0 && minutesOf(blocks) > avail && blocks[i].sets > MIN_SETS) blocks[i] = { ...blocks[i], sets: blocks[i].sets - 1 }
  const s = longestSteady(blocks)
  let cutSteady = 0
  if (s >= 0 && minutesOf(blocks) > avail) {
    const over = Math.ceil(minutesOf(blocks) - avail)
    const room = blocks[s].durationMin - 15
    if (room >= over) { blocks[s] = { ...blocks[s], durationMin: blocks[s].durationMin - over }; cutSteady = over }
  }
  if (minutesOf(blocks) > avail) return null
  const sets = before && blocks[i].sets !== before.sets
  if (!sets && !cutSteady) return null
  const changes = []
  if (sets) changes.push(`${intervalName(blocks[i])} instead of ${intervalName(before)}`)
  if (cutSteady) changes.push(`${cutSteady} min less steady riding`)
  let newName = `${name}, shortened`
  if (sets) {
    const was = intervalName(before), now = intervalName(blocks[i])
    newName = name.includes(was) ? name.replace(was, now) : `${name}, ${now}`
  }
  return { name: newName, blocks, change: changes.join(', ') }
}
