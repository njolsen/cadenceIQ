// An FTP suggestion from the rider's own rides (CIQ-143), for a rider with power but no FTP yet.
// Plain arithmetic on saved rides, no AI. Pure.
//
// From the last 8 weeks of rides with power (any source), the best of:
//   - 95% of the best 20 minutes, where the ride's samples gave one (best_efforts, CIQ-146)
//   - 95% of the normalized power of a ride 20–60 minutes long (a hard ride that short is
//     close to an all-out hour; longer rides average well under FTP, so they're left out)
// It's an estimate, never saved unless the rider accepts it, and a real test (CIQ-138) replaces it.

import { addDays } from './pmc.js'

export const SUGGEST_DAYS = 56
export const SUGGEST_FACTOR = 0.95
export const MIN_RIDE_S = 20 * 60
export const MAX_RIDE_S = 60 * 60
const FTP_MIN = 50
const FTP_MAX = 700

const isCycling = r => r?.sport === 'cycling' || r?.sport_type === 'virtual_ride' || r?.sport_type === 'ride'
const watts = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null)

// One ride → its best candidate { ftp, basis, watts } or null.
export function rideCandidate(ride) {
  if (!isCycling(ride)) return null
  const out = []
  const best20 = watts(ride.best_efforts?.[1200])
  if (best20) out.push({ basis: 'best20', watts: best20 })
  const np = watts(ride.normalized_power)
  const secs = Number(ride.moving_time_s) || 0
  if (np && secs >= MIN_RIDE_S && secs <= MAX_RIDE_S) out.push({ basis: 'np', watts: np })
  let best = null
  for (const c of out) {
    const ftp = Math.round(c.watts * SUGGEST_FACTOR)
    if (ftp < FTP_MIN || ftp > FTP_MAX) continue
    if (!best || ftp > best.ftp) best = { ...c, ftp }
  }
  return best
}

// Rides (rows or rides: date, name, sport, moving_time_s, normalized_power, best_efforts) and
// today → { ftp, basis, watts, ride } or { ftp: null, reason: 'no-power' | 'no-effort' }.
//   no-power: no ride with power in the last 8 weeks; no-effort: power, but no best 20 minutes
//   and no ride of 20–60 minutes to read it from.
export function suggestFtp(rides, today) {
  const since = addDays(today, -(SUGGEST_DAYS - 1))
  let best = null
  let anyPower = false
  for (const ride of rides ?? []) {
    if (!ride?.date || ride.date < since || ride.date > today || !isCycling(ride)) continue
    if (watts(ride.normalized_power) || watts(ride.avg_power) || ride.best_efforts) anyPower = true
    const c = rideCandidate(ride)
    if (c && (!best || c.ftp > best.ftp)) best = { ...c, ride }
  }
  if (best) return best
  return { ftp: null, reason: anyPower ? 'no-effort' : 'no-power' }
}

// What the suggestion says about itself.
export function suggestionSource(s) {
  if (!s?.ftp) return null
  const name = s.ride?.name ? `'${s.ride.name}'` : 'a ride'
  const how = s.basis === 'best20'
    ? `95% of your best 20 minutes (${s.watts} W)`
    : `95% of the normalized power (${s.watts} W)`
  return `Estimated from ${name} on ${s.ride?.date}: ${how}. Replace it with a test when you can.`
}

export function noSuggestionText(s) {
  if (s?.reason === 'no-effort') return 'Not enough power data to suggest an FTP yet: it needs a ride from the last 8 weeks with your best 20 minutes of power, or a hard 20–60 minute ride.'
  return 'Not enough power data to suggest an FTP yet: no rides with power in the last 8 weeks.'
}
