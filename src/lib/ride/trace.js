import { inRange } from './stepAnalysis'

// What the ride views (CIQ-229) draw from the seconds ridden so far. Pure.
//   trace = [{ t: where in the workout (s), seg: the step's id or the lap's number, power, hr, target }],
//   one per second pedaled; null for what's missing.

const mean = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null)

// The step or lap being ridden: the seconds since it last changed. → { seconds, avgPower, avgHr,
// maxPower, inRange (0–1, or null without targets) }
export function segment(trace, seg) {
  const list = []
  for (let i = trace.length - 1; i >= 0 && trace[i].seg === seg; i--) list.push(trace[i])
  const power = list.map(p => p.power).filter(Number.isFinite)
  const aimed = list.filter(p => Number.isFinite(p.power) && Number.isFinite(p.target))
  return {
    seconds: list.length,
    avgPower: mean(power),
    maxPower: power.length ? Math.max(...power) : null,
    avgHr: mean(list.map(p => p.hr).filter(v => v > 0)),
    inRange: aimed.length ? aimed.filter(p => inRange(p.power, p.target)).length / aimed.length : null,
  }
}

// The whole ride's share of seconds on target, or null.
export function onTarget(trace) {
  const aimed = trace.filter(p => Number.isFinite(p.power) && Number.isFinite(p.target))
  return aimed.length ? aimed.filter(p => inRange(p.power, p.target)).length / aimed.length : null
}

// Work done against the plan so far, in kJ: + ahead, − behind; null without targets.
export function workGap(trace) {
  let joules = 0, n = 0
  for (const p of trace) {
    if (!Number.isFinite(p.power) || !Number.isFinite(p.target)) continue
    joules += p.power - p.target
    n += 1
  }
  return n ? joules / 1000 : null
}

// Every lap ridden, for a free ride: [{ n, seconds, avgPower, avgHr }], newest first.
export function lapRows(trace) {
  const laps = new Map()
  for (const p of trace) (laps.get(p.seg) ?? laps.set(p.seg, []).get(p.seg)).push(p)
  return [...laps].map(([seg, list]) => ({
    n: seg + 1, seconds: list.length,
    avgPower: mean(list.map(p => p.power).filter(Number.isFinite)),
    avgHr: mean(list.map(p => p.hr).filter(v => v > 0)),
  })).reverse()
}

// The part of the workout to show: all of it, or a window around now with more ahead than behind.
export const WINDOW = { BACK_S: 180, AHEAD_S: 300 }
export function viewRange(t, length, whole) {
  if (whole) return { from: 0, to: Math.max(1, length ?? t) }
  const from = Math.max(0, t - WINDOW.BACK_S)
  return { from, to: from + WINDOW.BACK_S + WINDOW.AHEAD_S }
}

// The power ridden between two moments of the workout as lines of [t, watts], each point the
// average of `smooth` seconds, at most `points` of them. A skip or a back-step breaks the line; a
// part ridden again shows the last time.
export function powerLines(trace, { from, to }, { smooth = 3, points = 240 } = {}) {
  const byT = new Map()
  for (const p of trace) if (p.t >= from && p.t <= to && Number.isFinite(p.power)) byT.set(p.t, p.power)
  const every = Math.max(1, Math.ceil((to - from) / points))
  const lines = []
  let line = null, last = null
  for (const t of [...byT.keys()].sort((a, b) => a - b)) {
    if (last == null || t - last > 1) { line = []; lines.push(line) }
    last = t
    if (line.length && (t - from) % every !== 0) continue
    let sum = 0, n = 0
    for (let k = 0; k < Math.max(smooth, every); k++) if (byT.has(t - k)) { sum += byT.get(t - k); n += 1 }
    line.push([t, sum / n])
  }
  return lines
}
