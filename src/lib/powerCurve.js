import { addDays } from './pmc.js'

// The power curve (CIQ-201): the best 5-second, 1, 5, 20 and 60-minute power over a range of
// days, from the rides that carry their best efforts (lib/bestEfforts.js: rides recorded in
// CadenceIQ, .fit files, Garmin activity details; never Strava, which sends no streams). Pure.

export const CURVE = [
  { secs: 5, label: '5 s' },
  { secs: 60, label: '1 min' },
  { secs: 300, label: '5 min' },
  { secs: 1200, label: '20 min' },
  { secs: 3600, label: '60 min' },
]

// rides with best_efforts + a range ending today → [{ secs, label, watts, wkg, date, name }]
// (watts null where no ride in the range has that duration), or null when none has any.
export function powerCurve(rides, { days, today, weight } = {}) {
  const from = days ? addDays(today, -days) : null
  const inRange = (rides ?? []).filter(r => r?.best_efforts && (!from || (r.date >= from && r.date <= today)))
  const points = CURVE.map(({ secs, label }) => {
    let best = null
    for (const r of inRange) {
      const w = r.best_efforts[secs]
      if (Number.isFinite(w) && w > 0 && (!best || w > best.watts)) best = { watts: w, date: r.date, name: r.name ?? null }
    }
    return {
      secs, label, watts: best?.watts ?? null, date: best?.date ?? null, name: best?.name ?? null,
      wkg: best && weight > 0 ? Math.round((best.watts / weight) * 10) / 10 : null,
    }
  })
  return points.some(p => p.watts != null) ? points : null
}

// How many rides in the range the curve read (for the note under it).
export const curveRideCount = (rides, { days, today } = {}) => {
  const from = days ? addDays(today, -days) : null
  return (rides ?? []).filter(r => r?.best_efforts && (!from || (r.date >= from && r.date <= today))).length
}
