import { rideLength } from './ride'

// Changing the workout while riding it (CIQ-227): each step keeps an `id`, so what was already
// ridden still belongs to its step when others are added, removed or resized. Pure; every function
// takes the ride's steps ([{ id, dur (s), v (share of FTP) }]) and returns them laid out again.
export const EDIT = {
  DUR_STEP: 60,        // − / + changes a step by a minute
  MIN_DUR: 30,         // the shortest a step can be made
  MAX_DUR: 3 * 3600,
  LEFT_S: 10,          // the step being ridden keeps at least this much still to ride
  V_STEP: 0.05,        // − / + changes a step by 5% of FTP
  MIN_V: 0.3,
  MAX_V: 2,
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

// Give every step its index, start and end again (ids are kept; a step without one gets its index).
export function layoutSteps(steps) {
  let start = 0
  return steps.map((s, index) => {
    const step = { ...s, id: s.id ?? index, index, start, end: start + s.dur }
    start = step.end
    return step
  })
}

const nextId = steps => steps.reduce((m, s) => Math.max(m, s.id), -1) + 1

// A new length and / or intensity for one step. t = where the ride is, so the step being ridden
// never ends before now.
export function changeStep(steps, id, { dur, v } = {}, t = 0) {
  return layoutSteps(steps.map(s => {
    if (s.id !== id) return s
    const ridden = t > s.start ? t - s.start + EDIT.LEFT_S : 0
    return {
      ...s,
      dur: dur == null ? s.dur : clamp(Math.round(dur), Math.max(EDIT.MIN_DUR, ridden), Math.max(EDIT.MAX_DUR, ridden)),
      v: v == null ? s.v : clamp(Math.round(v * 100) / 100, EDIT.MIN_V, EDIT.MAX_V),
    }
  }))
}

// Take out a step that hasn't started; the one being ridden is skipped instead.
export const removeStep = (steps, id, t = 0) => layoutSteps(steps.filter(s => s.id !== id || s.start <= t))

// Put new steps ([{ dur, v }]) after the step with this id, or last.
export function insertAfter(steps, id, added) {
  const at = steps.findIndex(s => s.id === id)
  const i = at < 0 ? steps.length : at + 1
  const first = nextId(steps)
  return layoutSteps([...steps.slice(0, i), ...added.map((s, k) => ({ dur: s.dur, v: s.v, id: first + k })), ...steps.slice(i)])
}

// One more of this interval: the step and, when the next one is easier (its rest), that too, again
// right after them.
export function repeatInterval(steps, id) {
  const at = steps.findIndex(s => s.id === id)
  if (at < 0) return steps
  const rest = steps[at + 1]
  const set = rest && rest.v < steps[at].v ? [steps[at], rest] : [steps[at]]
  return insertAfter(steps, set.at(-1).id, set)
}

// How the workout's length changed against the one it started as: '+6 min', '-2 min', or null.
export function lengthChange(steps, original) {
  const min = Math.round((rideLength(steps) - original) / 60)
  return min ? `${min > 0 ? '+' : '−'}${Math.abs(min)} min` : null
}
