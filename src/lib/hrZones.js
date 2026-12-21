// Heart rate zones (CIQ-211), from the rider's own numbers in the Profile drawer: threshold heart
// rate (the average of the last 20 minutes of a 30-minute all-out ride) or, when that's all they
// know, max heart rate. No number → null (no zones; never a guess from age).

export const HR = {
  MIN: 100, // a threshold or max heart rate outside this is a typo
  MAX: 230,
}

// Friel's cycling zones as % of threshold heart rate (5a–c shown as one Z5).
const FROM_THRESHOLD = [0.81, 0.90, 0.94, 1.00]
// The usual five zones as % of max heart rate.
const FROM_MAX = [0.60, 0.70, 0.80, 0.90]

const NAMES = [
  ['Z1', 'Recovery'], ['Z2', 'Endurance'], ['Z3', 'Tempo'], ['Z4', 'Threshold'], ['Z5', 'VO2 max'],
]

// A heart rate typed in the drawer → a whole number in range, else null.
export function cleanHr(v) {
  if (v === '' || v == null) return null
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n >= HR.MIN && n <= HR.MAX ? n : null
}

export const hrError = v => (v === '' || v == null || cleanHr(v) != null ? null : `Heart rate must be between ${HR.MIN} and ${HR.MAX} bpm`)

// → { basis: 'threshold' | 'max', zones: [{ id, name, label, low, high, color }] } or null.
// Threshold wins when both are set (it fits training better than max).
export function hrZones({ thresholdHr, maxHr } = {}) {
  const lthr = cleanHr(thresholdHr), max = cleanHr(maxHr)
  const base = lthr ?? max
  if (!base) return null
  const cuts = (lthr ? FROM_THRESHOLD : FROM_MAX).map(p => Math.round(base * p))
  const zones = NAMES.map(([name, label], i) => ({
    id: `h${i + 1}`, name, label,
    low: i === 0 ? 0 : cuts[i - 1],
    high: i < cuts.length ? cuts[i] - 1 : null,
    color: `var(--zone-${i + 1})`,
  }))
  return { basis: lthr ? 'threshold' : 'max', zones }
}

export const hrBasisText = basis => (basis === 'threshold' ? 'From your threshold heart rate' : 'From your max heart rate')
