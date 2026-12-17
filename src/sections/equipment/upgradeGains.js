import { todayIso } from '../../lib/dates'
import { addDays } from '../../lib/pmc'
import { bikeLinked, isIndoor } from '../../lib/rideBikes'
import { KM_PER_MI } from '../../lib/units'

// Did that upgrade make me faster? (CIQ-38) An equipment change (a part's install date, a
// bike fit, a new bike) splits the rides on that bike into the weeks before and after it;
// each side's average speed (outdoor rides), average power and power per heartbeat are
// compared, with how sure we can be and what else changed (fitness, terrain, days so far).
// Rides come from assignRides() (lib/rideBikes.js, CIQ-118): each ride once, on the bike it was on.

export const WINDOW_DAYS = 56     // 8 weeks either side
export const MIN_RIDES = 3        // per side, for any verdict
export const MIN_MINUTES = 20     // shorter rides say little

// Every change in the garage worth comparing, newest first:
// [{ id, kind: 'part' | 'fit' | 'bike', bikeId, bikeName, date, label, linked }]
// A part installed with the bike is the bike's own change, not a separate one.
export function equipmentChanges({ bikes = [], components = {}, fits = {} }) {
  const out = []
  for (const bike of bikes) {
    const linked = bikeLinked(bike)
    const base = { bikeId: bike.id, bikeName: bike.name, linked }
    if (bike.purchasedOn) out.push({ ...base, id: `bike:${bike.id}`, kind: 'bike', date: bike.purchasedOn, label: `New bike: ${bike.name}` })
    for (const c of components[bike.id] ?? []) {
      if (c.installedWithBike || !c.lastReplaced) continue
      out.push({ ...base, id: `part:${c.id}`, kind: 'part', date: c.lastReplaced, label: `${c.name} on ${bike.name}` })
    }
    for (const f of fits[bike.id] ?? []) {
      if (!f.fitDate) continue
      out.push({ ...base, id: `fit:${f.id}`, kind: 'fit', date: f.fitDate, label: `Bike fit on ${bike.name}${f.fitter ? ` (${f.fitter})` : ''}` })
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label))
}

const num = v => (v == null || v === '' ? null : Number(v))
const indoor = r => r.indoor ?? isIndoor(r)

// One saved row → what the comparison reads, or null for a ride too short or without a time.
export function rideNumbers(r) {
  const s = num(r.moving_time_s)
  if (!s || s < MIN_MINUTES * 60 || !r.date) return null
  const km = (num(r.distance_m) ?? 0) / 1000
  const power = num(r.avg_power) || null
  const effort = num(r.normalized_power) || power
  const hr = num(r.avg_hr) || null
  return {
    date: r.date,
    minutes: s / 60,
    indoor: indoor(r),
    kmh: !indoor(r) && km > 0 ? km / (s / 3600) : null,
    climb: km > 0 ? (num(r.elevation_gain_m) ?? 0) / km : null, // metres per km
    power,
    ef: effort && hr ? effort / hr : null,
  }
}

function stats(values) {
  const n = values.length
  if (!n) return { n: 0, mean: null, sd: null }
  const mean = values.reduce((a, b) => a + b, 0) / n
  const sd = n > 1 ? Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : 0
  return { n, mean, sd }
}

// Before vs after for one metric. verdict: 'few' (under MIN_RIDES a side), 'none' (the gap is
// within the ride-to-ride spread), 'maybe', 'likely' (about two standard errors or more).
export function compareMetric(before, after) {
  const b = stats(before), a = stats(after)
  if (b.n < MIN_RIDES || a.n < MIN_RIDES) return { before: b, after: a, diff: null, pct: null, z: null, verdict: 'few' }
  const diff = a.mean - b.mean
  const se = Math.sqrt(b.sd ** 2 / b.n + a.sd ** 2 / a.n)
  const z = se > 0 ? Math.abs(diff) / se : (diff === 0 ? 0 : Infinity)
  const verdict = z < 1 ? 'none' : z < 2 ? 'maybe' : 'likely'
  return { before: b, after: a, diff, pct: b.mean ? (diff / b.mean) * 100 : null, z, verdict }
}

const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

// Average CTL over [from, to] from the stored daily series, or null without it.
function meanCtl(series, from, to) {
  return avg((series ?? []).filter(d => d.date >= from && d.date <= to).map(d => d.ctl))
}

// The comparison for one change. rows: assignRides() of loadGarage's rideRows (each with
// bikeId); series: daily_metrics points ([{ date, ctl }], optional); garage: the bikes.
// → { status: 'unlinked' | 'future' | 'ready', window, sides, metrics: { speed, power, ef }, context, caveats }
export function compareChange(change, { garage, rows = [], series = null, today = todayIso() }) {
  const bike = garage.bikes.find(b => b.id === change.bikeId)
  if (!bikeLinked(bike)) return { status: 'unlinked' }
  const on = r => r.bikeId === bike.id
  if (change.date >= today) return { status: 'future' }

  const beforeFrom = addDays(change.date, -WINDOW_DAYS)
  const afterTo = [addDays(change.date, WINDOW_DAYS), today].sort()[0]
  // A new bike: before = your other bikes' rides, after = this one's. Otherwise this bike both sides.
  // (A ride on no bike of yours, e.g. Strava gear you haven't linked, is still another bike's.)
  const onBefore = r => (change.kind === 'bike' ? (r.bikeId ? !on(r) : r.sport === 'cycling') : on(r))
  const rides = rows.map(r => ({ r, x: rideNumbers(r) })).filter(({ x }) => x)
  const before = rides.filter(({ r, x }) => x.date >= beforeFrom && x.date < change.date && onBefore(r)).map(({ x }) => x)
  const after = rides.filter(({ r, x }) => x.date > change.date && x.date <= afterTo && on(r)).map(({ x }) => x)

  const pick = (list, key) => list.map(x => x[key]).filter(v => v != null)
  const metrics = {
    speed: compareMetric(pick(before, 'kmh'), pick(after, 'kmh')),
    power: compareMetric(pick(before, 'power'), pick(after, 'power')),
    ef: compareMetric(pick(before, 'ef'), pick(after, 'ef')),
  }
  const side = list => ({
    rides: list.length,
    outdoor: list.filter(x => !x.indoor).length,
    minutes: avg(list.map(x => x.minutes)),
    climb: avg(list.filter(x => !x.indoor).map(x => x.climb).filter(v => v != null)),
  })
  const context = {
    before: { ...side(before), ctl: meanCtl(series, beforeFrom, addDays(change.date, -1)) },
    after: { ...side(after), ctl: meanCtl(series, addDays(change.date, 1), afterTo) },
    daysSince: Math.round((new Date(afterTo) - new Date(change.date)) / 86400000),
  }
  return { status: 'ready', window: { beforeFrom, afterTo }, metrics, context, caveats: caveats(context) }
}

// What else changed between the two sides, worded for the rider.
export function caveats({ before, after, daysSince }) {
  const out = []
  if (daysSince < 21) out.push(`Only ${daysSince} day${daysSince === 1 ? '' : 's'} since the change: give it a few weeks.`)
  if (before.ctl != null && after.ctl != null && before.ctl > 0 && Math.abs(after.ctl - before.ctl) / before.ctl >= 0.1) {
    out.push(`Your fitness changed too (CTL ${Math.round(before.ctl)} → ${Math.round(after.ctl)}), which moves power and speed on its own.`)
  }
  if (before.climb != null && after.climb != null && Math.max(before.climb, after.climb) >= 5 &&
      Math.abs(after.climb - before.climb) / Math.max(before.climb, after.climb) >= 0.3) {
    out.push(`The routes differ: ${Math.round(before.climb)} m climbing per km before, ${Math.round(after.climb)} after.`)
  }
  out.push('Weather, wind, routes and who you rode with aren\'t accounted for.')
  return out
}

// Speed in the profile's units (the garage works in miles unless the profile is metric).
export function speedIn(kmh, units) {
  if (kmh == null) return null
  return units === 'metric' ? kmh : kmh / KM_PER_MI
}
export const speedUnit = units => (units === 'metric' ? 'km/h' : 'mph')
