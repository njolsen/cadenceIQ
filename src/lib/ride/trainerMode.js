// How the trainer is driven (CIQ-202): ERG holds watts, gradient rides a slope (the trainer's
// Indoor Bike Simulation), resistance holds a level. Pure, no React; useRide picks the mode and
// services/bluetooth.js sends it. Every number is here.

export const TRAINER = {
  GRADE_STEP: 0.5,     // gradient − / + in %
  GRADE_MIN: -10,
  GRADE_MAX: 20,
  LEVEL_STEP: 5,       // resistance − / + in % of the trainer's range
  LEVEL_MIN: 0,
  LEVEL_MAX: 100,
  START_LEVEL: 30,     // where resistance starts
  LEVEL_RANGE: { min: 0, max: 25.4, step: 0.1 }, // FTMS levels when the trainer doesn't say its own
  DEFAULT_KG: 75,      // rider weight for the speed when the profile has none
  BIKE_KG: 8,
  CRR: 0.004,          // rolling resistance on a smooth road (the trainer is sent the same, ftmsControl.js)
  CDA: 0.32,           // m², a rider on the hoods
  RHO: 1.2,            // kg/m³, air
  G: 9.81,
}

// Power match: hold ERG to the power meter's watts. The trainer's watts minus the meter's, over the
// last MATCH.WINDOW seconds both were pedaled, from MATCH.MIN of them, at most ±MATCH.MAX, in
// steps of MATCH.ROUND (so the trainer isn't sent a new target every second).
export const MATCH = { WINDOW: 30, MIN: 10, MAX: 60, ROUND: 5 }

export const MODES = [
  { key: 'erg', label: 'ERG', hint: 'The trainer holds the watts whatever your cadence' },
  { key: 'gradient', label: 'Gradient', hint: 'Ride a slope: change gear for effort' },
  { key: 'resistance', label: 'Resistance', hint: 'A fixed resistance level' },
]

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const snap = (v, step) => Math.round(v / step) * step

export const clampGrade = g => +clamp(snap(Number(g) || 0, TRAINER.GRADE_STEP), TRAINER.GRADE_MIN, TRAINER.GRADE_MAX).toFixed(1)
export const clampLevel = l => clamp(snap(Number(l) || 0, TRAINER.LEVEL_STEP), TRAINER.LEVEL_MIN, TRAINER.LEVEL_MAX)

// Which modes this trainer takes: features = parseFtmsFeatures() (null until read: assume it can),
// control = it has a control point. ERG also needs an FTP or a free ride (canErg in useRide).
export function trainerModes(features, control) {
  if (!control) return []
  const can = key => !features || features[key] !== false
  return MODES.filter(m => can(m.key === 'gradient' ? 'simulation' : m.key))
}

// A level in % → the trainer's own level, within its range (FTMS Target Resistance: 0–25.4).
export function trainerLevel(percent, range = TRAINER.LEVEL_RANGE) {
  const r = range ?? TRAINER.LEVEL_RANGE
  const level = r.min + (r.max - r.min) * clampLevel(percent) / 100
  return +clamp(snap(level, r.step || 0.1), 0, 25.4).toFixed(1)
}

// The speed a rider of riderKg (+ the bike) would go at this power on this gradient, in km/h:
// P = v · (m g (sin θ + Crr cos θ) + ½ ρ CdA v²), solved for v. 0 at 0 W or when the slope wins.
export function virtualSpeedKmh(power, gradePct, riderKg) {
  if (!(power > 0)) return 0
  const m = (riderKg > 0 ? riderKg : TRAINER.DEFAULT_KG) + TRAINER.BIKE_KG
  const theta = Math.atan((Number(gradePct) || 0) / 100)
  const slope = m * TRAINER.G * (Math.sin(theta) + TRAINER.CRR * Math.cos(theta))
  const need = v => v * (slope + 0.5 * TRAINER.RHO * TRAINER.CDA * v * v)
  let lo = 0, hi = 40 // m/s
  if (need(hi) < power) return hi * 3.6
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (need(mid) < power) lo = mid
    else hi = mid
  }
  return +(lo * 3.6).toFixed(1)
}

// One second of power match: both devices' watts, kept only while both are pedaled.
export function addMatchPair(pairs, trainerW, meterW) {
  if (!(trainerW > 0) || !(meterW > 0)) return pairs
  return [...pairs, trainerW - meterW].slice(-MATCH.WINDOW)
}

// The watts to add to ERG's target so the power meter reads it; 0 until there's enough.
export function matchOffset(diffs) {
  if (!diffs || diffs.length < MATCH.MIN) return 0
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length
  return clamp(snap(mean, MATCH.ROUND), -MATCH.MAX, MATCH.MAX) || 0
}

// Power match in words, for the trainer's row.
export function matchText(offset, on) {
  if (!on) return 'Off: ERG holds the trainer\'s own watts.'
  if (!offset) return 'On: ERG follows your power meter. The trainer and the meter agree so far.'
  return `On: ERG follows your power meter. The trainer reads ${Math.abs(offset)} W ${offset > 0 ? 'above' : 'below'} it, so it's told ${offset > 0 ? 'more' : 'less'}.`
}

export const gradeText = g => `${g > 0 ? '+' : ''}${Number(g).toFixed(1)}%`
