// Heart rate zones (CIQ-211), from the rider's own numbers in the Profile drawer: threshold heart
// rate (the average of the last 20 minutes of a 30-minute all-out ride) or, when that's all they
// know, max heart rate. The rider can set their own zones instead (CIQ-232), kept as the heart
// rates Z2–Z5 start at (cuts). No number and no cuts → null (no zones; never a guess from age).

export const HR = {
  MIN: 100, // a threshold or max heart rate outside this is a typo
  MAX: 230,
  ZONE_MIN: 60, // the lowest a rider's own Z2 can start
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

// A rider's own zones → the four whole heart rates Z2–Z5 start at, rising, else null.
export function cleanHrCuts(cuts) {
  if (!Array.isArray(cuts) || cuts.length !== NAMES.length - 1) return null
  const n = cuts.map(c => (c === '' || c == null ? NaN : Math.round(Number(c))))
  const ok = n.every((v, i) => Number.isFinite(v) && v >= HR.ZONE_MIN && v <= HR.MAX && (i === 0 || v > n[i - 1]))
  return ok ? n : null
}

export const hrCutsError = cuts => (cuts == null || cleanHrCuts(cuts) ? null
  : `Fill in every heart rate zone, each higher than the one before, between ${HR.ZONE_MIN} and ${HR.MAX} bpm`)

// Zones from the four starting points. A cut may be '' while it's being typed.
export function zonesFromCuts(cuts) {
  return NAMES.map(([name, label], i) => ({
    id: `h${i + 1}`, name, label,
    low: i === 0 ? 0 : cuts[i - 1],
    high: i >= cuts.length ? null : cuts[i] === '' ? '' : cuts[i] - 1,
    color: `var(--zone-${i + 1})`,
  }))
}

// → { basis: 'own' | 'threshold' | 'max', zones: [{ id, name, label, low, high, color }] } or null.
// The rider's own zones win; then threshold (it fits training better than max).
export function hrZones({ thresholdHr, maxHr, hrZoneCuts } = {}) {
  const own = cleanHrCuts(hrZoneCuts)
  if (own) return { basis: 'own', zones: zonesFromCuts(own) }
  const lthr = cleanHr(thresholdHr), max = cleanHr(maxHr)
  const base = lthr ?? max
  if (!base) return null
  const cuts = (lthr ? FROM_THRESHOLD : FROM_MAX).map(p => Math.round(base * p))
  return { basis: lthr ? 'threshold' : 'max', zones: zonesFromCuts(cuts) }
}

export const hrBasisText = basis => ({ own: 'Your own zones', threshold: 'From your threshold heart rate', max: 'From your max heart rate' })[basis]
