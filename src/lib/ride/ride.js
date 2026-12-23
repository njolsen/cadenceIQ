// Riding a planned workout indoors (CIQ-199): the workout as timed steps, where the rider is in
// it, each step's target and the ride's running numbers. Pure, no React; the ride view
// (components/ride/) ticks it once a second.
import { workoutSegments, zoneName } from '../../sections/athlete/calendar/workout-builder/workoutMath'
import { normalizedPower } from '../trackFiles'
import { rideLoad } from '../tss'

export const RIDE = {
  COUNTDOWN_S: 5,       // the countdown before a hard step
  HARD: 0.88,           // a step at this share of FTP or more is hard (Z4 and up, as the builder)
  BIAS_STEP: 5,         // intensity − / + in percent
  BIAS_MIN: 50,
  BIAS_MAX: 150,
  HOLD_STEP: 5,         // a free ride's held watts − / +
  HOLD_MIN: 30,
  HOLD_MAX: 1000,
  SMOOTH_MS: 3000,      // the big Power number: the average of the last 3 s (one pedal stroke swings it)
  ERG_LEAD_S: 2,        // ERG: send the next step's watts this early, so the trainer has ramped as the step starts
  ERG_RESEND_MS: 5000,  // ERG: send the target again this often, so a missed write or a trainer reset recovers
}

// The average power over the last `ms` of readings [{ at, power }] (ms clock); null when none.
export function averagePower(points, at, ms = RIDE.SMOOTH_MS) {
  const recent = (points ?? []).filter(p => Number.isFinite(p.power) && p.at > at - ms && p.at <= at)
  return recent.length ? recent.reduce((sum, p) => sum + p.power, 0) / recent.length : null
}

// The last `ms` of readings, with this one added (what averagePower() needs).
export const keepRecent = (points, point, ms = RIDE.SMOOTH_MS) => [...(points ?? []).filter(p => p.at > point.at - ms), point]

// Open the ride view from anywhere (the calendar, the Overview): startRide({ name, blocks, date, id }).
export const START_RIDE = 'ciq:start-ride'
export function startRide(workout) {
  window.dispatchEvent(new CustomEvent(START_RIDE, { detail: workout }))
}

// A ride without a workout (CIQ-228): no steps, no end; the ride view keeps laps instead.
export const FREE_RIDE = { id: null, name: 'Free ride', openEnded: true, blocks: [] }

// Can this workout be ridden? It needs steps with a length.
export const rideable = workout => rideSteps(workout?.blocks).length > 0

// The workout's blocks → [{ index, start, dur, end, v }] in seconds; v = share of FTP. feel: the
// block is ridden by feel, on a gradient instead of ERG (CIQ-202: the builder's 'Ride by feel').
export function rideSteps(blocks) {
  let start = 0
  return (blocks ?? [])
    .flatMap((b, block) => workoutSegments([b]).map(g => ({ dur: Math.round((Number(g.dur) || 0) * 60), v: Number(g.v) || 0, block, feel: Boolean(b.feel) })))
    .filter(g => g.dur > 0)
    .map((g, index) => {
      const step = { index, start, dur: g.dur, end: start + g.dur, v: g.v, block: g.block, ...(g.feel ? { feel: true } : {}) }
      start = step.end
      return step
    })
}

export const rideLength = steps => steps.length ? steps[steps.length - 1].end : 0

// Where t seconds is: { step, next, into, left, done }. Past the end: done with the last step.
export function stepAt(steps, t) {
  if (!steps.length) return { step: null, next: null, into: 0, left: 0, done: true }
  const i = steps.findIndex(s => t < s.end)
  if (i < 0) return { step: steps[steps.length - 1], next: null, into: 0, left: 0, done: true }
  const step = steps[i]
  return { step, next: steps[i + 1] ?? null, into: t - step.start, left: step.end - t, done: false }
}

// Watts for a step at the rider's FTP and intensity (percent); null without an FTP.
export function targetWatts(step, ftp, bias = 100) {
  if (!step || !(ftp > 0)) return null
  return Math.round(step.v * ftp * bias / 100)
}

export const clampBias = b => Math.min(RIDE.BIAS_MAX, Math.max(RIDE.BIAS_MIN, b))

export const clampHold = w => Math.min(RIDE.HOLD_MAX, Math.max(RIDE.HOLD_MIN, Math.round(w / RIDE.HOLD_STEP) * RIDE.HOLD_STEP))

// The start of the step to go back to: the current one's start, or the one before if we're
// within its first few seconds (like a music player).
export function backTo(steps, t) {
  const { step, done } = stepAt(steps, t)
  if (!step) return 0
  if (done) return step.start
  if (t - step.start > 3 || step.index === 0) return step.start
  return steps[step.index - 1].start
}

export const skipTo = (steps, t) => {
  const { step, done } = stepAt(steps, t)
  return done || !step ? rideLength(steps) : step.end
}

// Seconds of countdown before the next hard step starts, else null.
export function countdown(steps, t) {
  const { next, left, done, step } = stepAt(steps, t)
  if (done || !next || next.v < RIDE.HARD || (step && step.v >= RIDE.HARD)) return null
  return left <= RIDE.COUNTDOWN_S ? left : null
}

// The watts ERG should hold at t: the step's, or from ERG_LEAD_S before its end the next one's
// (unless that one is ridden free). skip = the indexes of free steps.
export function ergWatts(steps, t, ftp, bias = 100, skip = []) {
  const { step, next, left, done } = stepAt(steps, t)
  const early = !done && next && left <= RIDE.ERG_LEAD_S && !skip.includes(next.index)
  return targetWatts(early ? next : step, ftp, bias)
}

// A step in words: 'Z4 · 95% FTP' and its watts when known.
export function stepLabel(step, ftp, bias = 100) {
  if (!step) return ''
  const pct = Math.round(step.v * bias)
  const w = targetWatts(step, ftp, bias)
  return `${zoneName(step.v)} · ${pct}% FTP${w != null ? ` · ${w} W` : ''}`
}

// 'm:ss' or 'h:mm:ss'.
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return `${h ? `${h}:` : ''}${mm}:${String(r).padStart(2, '0')}`
}

// The ride's numbers, one second at a time. A reading's missing values don't count against the
// averages (a strap not connected isn't 0 bpm); power counts zeros (coasting is part of the ride).
export const emptyStats = () => ({ seconds: 0, watts: [], hrSum: 0, hrN: 0, cadSum: 0, cadN: 0, maxPower: 0 })

export function addSecond(stats, reading = {}) {
  const power = Number.isFinite(reading.power) ? Math.max(0, reading.power) : null
  const hr = reading.hr > 0 ? reading.hr : null
  const cad = reading.cadence > 0 ? reading.cadence : null
  return {
    seconds: stats.seconds + 1,
    watts: power == null ? stats.watts : [...stats.watts, power],
    hrSum: stats.hrSum + (hr ?? 0), hrN: stats.hrN + (hr ? 1 : 0),
    cadSum: stats.cadSum + (cad ?? 0), cadN: stats.cadN + (cad ? 1 : 0),
    maxPower: Math.max(stats.maxPower, power ?? 0),
  }
}

const mean = (sum, n) => n ? Math.round(sum / n) : null

// → { seconds, avgPower, maxPower, np, avgHr, avgCadence, tss, tssEstimated, intensityFactor }
export function rideSummary(stats, ftp) {
  const avgPower = stats.watts.length ? Math.round(stats.watts.reduce((s, w) => s + w, 0) / stats.watts.length) : null
  const np = normalizedPower(stats.watts) || null
  const load = rideLoad({ seconds: stats.seconds, normalizedPower: np, avgPower, ftp })
  return {
    seconds: stats.seconds, avgPower, maxPower: stats.watts.length ? stats.maxPower : null, np,
    avgHr: mean(stats.hrSum, stats.hrN), avgCadence: mean(stats.cadSum, stats.cadN),
    tss: load.tss, tssEstimated: load.tssEstimated, intensityFactor: load.intensityFactor,
  }
}

// Is the rider pedaling? The ride's clock runs only then: power above 0, or with no power
// reading at all, cadence above 0. With neither (only a heart-rate strap) it can't tell, so it runs.
export function pedaling(reading = {}) {
  if (Number.isFinite(reading.power)) return reading.power > 0
  if (Number.isFinite(reading.cadence)) return reading.cadence > 0
  return true
}

// One reading from every connected device: power from a power meter if there is one, else the
// trainer; cadence from the trainer, else the power meter, else the cadence sensor; heart rate
// from the strap. Stale readings (lib/ble/devices.js isStale) are passed in as missing.
export function combine({ trainer, power, cadence, hr } = {}) {
  const pick = (...vals) => vals.find(v => Number.isFinite(v))
  return {
    power: pick(power?.power, trainer?.power),
    // the same device's last 3 s (lib/ride averagePower(), kept by DevicesContext)
    power3s: Number.isFinite(power?.power) ? pick(power.power3s, power.power) : pick(trainer?.power3s, trainer?.power),
    cadence: pick(trainer?.cadence, power?.cadence, cadence?.cadence),
    hr: pick(hr?.hr, trainer?.hr),
    speedKmh: pick(trainer?.speedKmh, cadence?.speedKmh),
  }
}

// What to tell the rider when the trainer doesn't take ERG (the reason from services/bluetooth.js).
export function ergProblemText(reason) {
  if (reason === 'not permitted' || reason === 'control lost') return 'The trainer isn\'t taking ERG from CadenceIQ, so it isn\'t holding the watts. Close other apps connected to it (Zwift, the trainer\'s own app, a bike computer set to control it); CadenceIQ asks again every few seconds.'
  if (reason === 'not supported') return 'This trainer doesn\'t take a target power over Bluetooth. Turn ERG off and ride the target by feel, or update the trainer\'s firmware.'
  return 'The trainer didn\'t take the target. Trying again every few seconds.'
}
