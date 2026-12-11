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
