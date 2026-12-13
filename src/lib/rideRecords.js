import { usesGarmin } from './garmin'

// Ride records (CIQ-55): the rider's best rides by a few honest measures, from their own saved
// rides. Shown on My profile in Social, to the rider only (Strava's and Garmin's terms: never
// to other riders). We keep one summary per ride, not power streams, so these are whole-ride
// bests (best normalized power over a ride of at least an hour, say), not best-20-minute powers.

export const POWER_RECORDS = [
  { key: 'np20',  label: 'Best NP, ride of 20 min+', minSeconds: 20 * 60 },
  { key: 'np60',  label: 'Best NP, ride of 1 h+',    minSeconds: 60 * 60 },
  { key: 'np120', label: 'Best NP, ride of 2 h+',    minSeconds: 120 * 60 },
]

const KM_PER_MI = 1.609344
const M_PER_FT = 0.3048

const isCycling = r => r?.sport === 'cycling' || r?.sport_type === 'virtual_ride' || r?.sport_type === 'ride'

function best(rides, value) {
  let top = null
  let topValue = 0
  for (const r of rides) {
    const v = value(r)
    if (Number.isFinite(v) && v > topValue) { top = r; topValue = v }
  }
  return top ? { ride: top, value: topValue } : null
}

const record = (key, label, found, text) => found && {
  key, label, value: found.value, text: text(found.value),
  date: found.ride.date, name: found.ride.name || 'Ride', source: found.ride.source,
  device: found.ride.device ?? null, estimated: key === 'tss' && Boolean(found.ride.tss_estimated),
}

const hm = seconds => {
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}

// rides: activities as the app holds them (rowToActivity / mergeActivities), units: 'imperial' | 'metric'.
// → { records: [{ key, label, value, text, date, name, source, device, estimated }], garmin }
export function rideRecords(rides, units = 'imperial') {
  const cycling = (Array.isArray(rides) ? rides : []).filter(isCycling)
  const metric = units === 'metric'
  const out = []
  for (const p of POWER_RECORDS) {
    const long = cycling.filter(r => (r.moving_time_s ?? 0) >= p.minSeconds)
    out.push(record(p.key, p.label, best(long, r => r.normalized_power), v => `${Math.round(v)} W`))
  }
  out.push(record('distance', 'Longest ride', best(cycling, r => r.distance_mi),
    v => metric ? `${(v * KM_PER_MI).toFixed(1)} km` : `${v.toFixed(1)} mi`))
  out.push(record('time', 'Longest time', best(cycling, r => r.moving_time_s), hm))
  out.push(record('climb', 'Most climbing', best(cycling, r => r.elevation_ft),
    v => metric ? `${Math.round(v * M_PER_FT).toLocaleString()} m` : `${Math.round(v).toLocaleString()} ft`))
  out.push(record('tss', 'Biggest training load', best(cycling, r => r.est_tss), v => `${Math.round(v)} TSS`))
  const records = out.filter(Boolean)
  return { records, garmin: usesGarmin(records) }
}

// W/kg from FTP and weight, or null when either is missing.
export function wattsPerKg(ftp, weightKg) {
  if (!(ftp > 0) || !(weightKg > 0)) return null
  return Math.round((ftp / weightKg) * 100) / 100
}
