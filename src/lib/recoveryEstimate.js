// A recovery score for wearables that don't make one (CIQ-169): Apple Watch, Fitbit, …
// Rules only, no AI, and pure, so the app, tests and any later server code agree.
//
// Each reading is compared with the rider's own normal: the same wearable's days in the
// BASELINE_DAYS before, from MIN_DAYS of them (so an SDNN from Apple is only ever compared with
// Apple's own SDNNs). How far today sits from that normal, in the rider's own day-to-day
// spread (a z-score, capped at ±MAX_Z), counts as:
//   HRV            higher is better (compared on a log scale, as HRV is skewed)
//   resting HR     lower is better
//   sleep          more is better
// recovery = USUAL_SCORE + POINTS_PER_SD × (the weighted z-scores of what's known), 1–99.
// So an ordinary morning for you is USUAL_SCORE, one spread better about +POINTS_PER_SD.
// A wearable's own score (Whoop) is never replaced: only days without one get an estimate.

export const BASELINE_DAYS = 30
export const MIN_DAYS = 7
export const ESTIMATE_WEIGHTS = { hrv: 0.5, rhr: 0.3, sleep: 0.2 }
export const USUAL_SCORE = 60
export const POINTS_PER_SD = 15
export const MAX_Z = 3
// The smallest spread counted, so a rider whose readings barely move isn't swung by noise.
export const MIN_SPREAD = { hrv: 0.05, rhr: 1.5, sleep: 0.4 }   // ln(ms), bpm, hours
export const ESTIMATED_BY = 'worked out by CadenceIQ'

const METRICS = {
  hrv: { read: d => (d.hrv > 0 ? Math.log(d.hrv) : null), sign: 1 },
  rhr: { read: d => (d.rhr > 0 ? d.rhr : null), sign: -1 },
  sleep: { read: d => (d.sleep > 0 ? d.sleep : null), sign: 1 },
}

const shift = (iso, days) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length
const sd = (xs, m) => Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// day: { date, source, hrv, rhr, sleep }; history: other days (any order; only the same source
// in the BASELINE_DAYS before counts). → { score, parts: [{ key, z, weight }] } or null when
// no reading has MIN_DAYS of history behind it.
export function estimateRecovery(day, history) {
  if (!day?.date) return null
  const from = shift(day.date, -BASELINE_DAYS)
  const before = (history ?? []).filter(d => d?.date >= from && d.date < day.date && d.source === day.source)
  const parts = []
  for (const [key, m] of Object.entries(METRICS)) {
    const today = m.read(day)
    const past = before.map(m.read).filter(v => v != null)
    if (today == null || past.length < MIN_DAYS) continue
    const usual = mean(past)
    const z = clamp((m.sign * (today - usual)) / Math.max(sd(past, usual), MIN_SPREAD[key]), -MAX_Z, MAX_Z)
    parts.push({ key, z: Math.round(z * 100) / 100, weight: ESTIMATE_WEIGHTS[key] })
  }
  if (!parts.length) return null
  const total = parts.reduce((s, p) => s + p.weight, 0)
  for (const p of parts) p.weight = Math.round((p.weight / total) * 1000) / 1000
  const z = parts.reduce((s, p) => s + p.z * p.weight, 0)
  return { score: Math.round(clamp(USUAL_SCORE + POINTS_PER_SD * z, 1, 99)), parts }
}

// Days (any sources, any order) → the same days, where one without a recovery score gets the
// estimate from the days before it (recovery, recoveryEstimated: true). Days that already have
// a score, or can't be estimated yet, come back as they were.
export function withEstimates(days) {
  const all = (days ?? []).filter(Boolean)
  return all.map(d => {
    if (d.recovery != null) return d
    const est = estimateRecovery(d, all)
    return est ? { ...d, recovery: est.score, recoveryEstimated: true } : d
  })
}
