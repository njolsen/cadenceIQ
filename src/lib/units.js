// Profile units and timezone helpers. The database stores weight in kg; the profile's
// `units` ('imperial' | 'metric') only changes how it is entered and shown.

export const KG_PER_LB = 0.45359237
export const WEIGHT_RANGE_KG = { min: 30, max: 200 }

export function weightUnit(units) {
  return units === 'metric' ? 'kg' : 'lb'
}

// kg → the number shown in the profile's units (1 decimal for lb, as entered for kg).
export function weightToDisplay(kg, units) {
  if (kg == null || kg === '') return ''
  const n = Number(kg)
  if (!Number.isFinite(n)) return ''
  return units === 'metric' ? n : Math.round((n / KG_PER_LB) * 10) / 10
}

// What the rider typed, in the profile's units → kg to 2 decimals (the column's precision),
// or null when empty. NaN when it isn't a number, so the caller can say so.
export function weightFromDisplay(value, units) {
  if (value === '' || value == null) return null
  const n = Number(value)
  if (!Number.isFinite(n)) return NaN
  const kg = units === 'metric' ? n : n * KG_PER_LB
  return Math.round(kg * 100) / 100
}

// The error to show for a weight in kg, or null when it's empty or in range.
export function weightError(kg, units) {
  if (kg === null) return null
  const { min, max } = WEIGHT_RANGE_KG
  if (Number.isFinite(kg) && kg >= min && kg <= max) return null
  return units === 'metric'
    ? `Weight must be between ${min} and ${max} kg`
    : `Weight must be between ${Math.ceil(min / KG_PER_LB)} and ${Math.floor(max / KG_PER_LB)} lb`
}

export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

// Every IANA zone the browser knows, with `current` first in the list if it's missing.
export function timezoneOptions(current) {
  let zones = []
  try {
    zones = Intl.supportedValuesOf('timeZone')
  } catch {
    zones = []
  }
  if (!zones.includes('UTC')) zones = [...zones, 'UTC']
  return current && !zones.includes(current) ? [current, ...zones] : zones
}

// Distances in the garage (CIQ-132): it counts in miles (stored as metres); the profile's units
// only change what's shown and typed. 'mi' | 'km'.
export const KM_PER_MI = 1.609344
export const distanceUnit = units => (units === 'metric' ? 'km' : 'mi')

// Miles → the whole number shown in the profile's units.
export function distanceToDisplay(mi, units) {
  const n = Number(mi)
  if (!Number.isFinite(n)) return 0
  return Math.round(units === 'metric' ? n * KM_PER_MI : n)
}

// '1,234 km' / '767 mi'.
export const formatDistance = (mi, units) => `${distanceToDisplay(mi, units).toLocaleString('en-US')} ${distanceUnit(units)}`

// A ride's distance (miles) in the profile's units with `digits` decimals: '12.3 km' / '7.6 mi'
// (CIQ-291: the calendar and the ride detail follow the units, not a hardcoded 'mi').
export function milesIn(mi, units, digits = 1) {
  const n = Number(mi)
  return Number.isFinite(n) ? (units === 'metric' ? n * KM_PER_MI : n).toFixed(digits) : ''
}
export const rideDistanceText = (mi, units, digits = 1) => `${milesIn(mi, units, digits)} ${distanceUnit(units)}`

// What the rider typed in the profile's units → miles, unrounded so km round-trip exactly.
// '' → null; not a number or below 0 → NaN.
export function distanceFromDisplay(value, units) {
  if (value === '' || value == null) return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return NaN
  return units === 'metric' ? n / KM_PER_MI : n
}

// '… at 2,500 mi …' in a default part's note → '… at 4,000 km …' for a metric rider (rounded to
// the nearest 100 km, as a guideline should be).
export function distanceInText(text, units) {
  if (units !== 'metric' || !text) return text
  return text.replace(/(\d[\d,]*) mi\b/g, (_, n) => `${(Math.round((Number(n.replace(/,/g, '')) * KM_PER_MI) / 100) * 100).toLocaleString('en-US')} km`)
}

// A speed in km/h (what trainers send, CIQ-198) in the profile's units, to 1 decimal.
export const speedUnit = units => (units === 'metric' ? 'km/h' : 'mph')
export const speedFromKmh = (kmh, units) => Math.round((units === 'metric' ? kmh : kmh / KM_PER_MI) * 10) / 10
// A ride's distance in the ride view and its summary: metres → '12.34' km or mi.
export const rideDistance = (m, units) => (m / 1000 / (units === 'metric' ? 1 : KM_PER_MI)).toFixed(2)
