import { rideSteps, stepAt, targetWatts } from './ride.js'

// How each step of a workout ridden in CadenceIQ went (CIQ-201): its target against the average
// power ridden and the share of seconds in range. Pure.
//   A ride recorded since CIQ-201 keeps each second's step and target (lib/ride/rideRecord.js), so
//   skips, back-steps and intensity changes are known. An older ride has neither: its seconds are
//   matched to the planned workout's steps in order, at today's FTP (`approximate`).

export const STEP_RANGE = {
  SHARE: 0.05,   // within ±5% of the target…
  MIN_W: 10,     // …or ±10 W, whichever is wider, counts as in range
  SHORT: 0.9,    // a step ridden for under 90% of its length reads as cut short
}

export const inRange = (watts, target) => Math.abs(watts - target) <= Math.max(STEP_RANGE.MIN_W, target * STEP_RANGE.SHARE)
const avg = (sum, n) => (n ? Math.round(sum / n) : null)

// The steps to read the ride against: the file's own, else the planned workout's blocks.
function stepsFor(fileSteps, blocks) {
  if (fileSteps?.length) {
    let start = 0
    return fileSteps.map((x, index) => {
      const step = { index, start, dur: x.dur, end: start + x.dur, v: x.v }
      start = step.end
      return step
    })
  }
  return rideSteps(blocks)
}

// → { steps: [{ index, v, planned, ridden, target, avgPower, inRange, state }], approximate } or null.
//   planned / ridden in seconds; target and avgPower in watts (null without them); inRange 0–1 or
//   null; state 'done' | 'short' | 'skipped'. null when there are no steps to read against.
export function stepResults({ samples, steps: fileSteps, blocks, ftp }) {
  const steps = stepsFor(fileSteps, blocks)
  if (!steps.length || !samples?.length) return null
  const recorded = samples.some(x => x.step != null)
  const acc = steps.map(() => ({ n: 0, pSum: 0, pN: 0, tSum: 0, tN: 0, inN: 0, both: 0 }))
  samples.forEach((x, i) => {
    const step = recorded ? steps[x.step] : stepAt(steps, i).step
    if (!step) return
    const a = acc[step.index]
    const target = recorded ? x.target : targetWatts(step, ftp)
    a.n += 1
    if (Number.isFinite(x.power)) { a.pSum += x.power; a.pN += 1 }
    if (Number.isFinite(target)) { a.tSum += target; a.tN += 1 }
    if (Number.isFinite(x.power) && Number.isFinite(target)) {
      a.both += 1
      if (inRange(x.power, target)) a.inN += 1
    }
  })
  return {
    approximate: !recorded,
    steps: steps.map((step, i) => {
      const a = acc[i]
      return {
        index: step.index, v: step.v, planned: step.dur, ridden: a.n,
        target: avg(a.tSum, a.tN), avgPower: avg(a.pSum, a.pN),
        inRange: a.both ? a.inN / a.both : null,
        state: a.n === 0 ? 'skipped' : a.n < step.dur * STEP_RANGE.SHORT ? 'short' : 'done',
      }
    }),
  }
}

// The whole ride: the share of seconds with a target that were in range, or null.
export function rideInRange(results) {
  let n = 0, inN = 0
  for (const s of results?.steps ?? []) {
    if (s.inRange == null) continue
    n += s.ridden
    inN += s.inRange * s.ridden
  }
  return n ? inN / n : null
}

// Neighbouring steps at the same share of FTP (a warm-up split into minutes) read as one row.
// A free ride's laps (v 0, no target; CIQ-228) stay apart.
export function mergeRuns(steps) {
  const out = []
  for (const s of steps) {
    const last = out[out.length - 1]
    if (last && last.v > 0 && last.v === s.v && last.state === s.state) {
      const both = (x, k) => (x[k] ?? 0)
      const ridden = last.ridden + s.ridden
      const weigh = k => (last[k] == null && s[k] == null ? null
        : ridden ? Math.round((both(last, k) * last.ridden + both(s, k) * s.ridden) / ridden) : null)
      const rangeN = (last.inRange ?? 0) * last.ridden + (s.inRange ?? 0) * s.ridden
      out[out.length - 1] = {
        ...last, planned: last.planned + s.planned, ridden,
        target: weigh('target'), avgPower: weigh('avgPower'),
        inRange: last.inRange == null && s.inRange == null ? null : ridden ? rangeN / ridden : null,
      }
    } else out.push({ ...s })
  }
  return out
}
