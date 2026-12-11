import { todayIso } from '../../lib/dates'
import { componentWear, isAgeBased, gearRides } from './garageData'

// Service reminders (CIQ-23): parts at 80% of their limit ('near') or past it ('due'), on
// active bikes and equipment. Helmets go by age: 5 years near, 7 due (as deriveAgeStatus).
export const NEAR = 0.8
const HELMET_YEARS = { near: 5, due: 7 }
const YEAR_MS = 365.25 * 86400000

// garage = { bikes, components: { bikeId: [...] }, gearRows } (loadGarage's shape) →
// [{ bikeId, bikeName, compId, name, level, pct, miles, limit, years }], due first, then most worn.
// A bike linked to a Strava bike counts its saved rides (CIQ-22), as on its card.
export function serviceReminders({ bikes, components, gearRows = [] }, today = todayIso()) {
  const { byGear } = gearRides(gearRows)
  const out = []
  for (const linked of bikes) {
    const bike = linked.stravaGearId ? { ...linked, rides: byGear[linked.stravaGearId] ?? [] } : linked
    if (bike.retiredOn) continue
    for (const c of components[bike.id] ?? []) {
      const base = { bikeId: bike.id, bikeName: bike.name, compId: c.id, name: c.name }
      if (isAgeBased(bike)) {
        if (!bike.purchasedOn) continue
        const years = (new Date(today + 'T12:00:00') - new Date(bike.purchasedOn + 'T12:00:00')) / YEAR_MS
        if (years >= HELMET_YEARS.near) out.push({ ...base, level: years >= HELMET_YEARS.due ? 'due' : 'near', pct: years / HELMET_YEARS.due, years: Math.floor(years) })
        continue
      }
      if (!c.limit) continue
      const { miles } = componentWear(c, bike, today)
      const pct = miles / c.limit
      if (pct >= NEAR) out.push({ ...base, level: pct >= 1 ? 'due' : 'near', pct, miles, limit: c.limit })
    }
  }
  return out.sort((a, b) => (a.level === b.level ? b.pct - a.pct : a.level === 'due' ? -1 : 1))
}

// "86% of 2,500 mi" / "2,710 of 2,500 mi" / "6 years old".
export function reminderDetail(r) {
  if (r.years != null) return `${r.years} years old`
  return r.level === 'due'
    ? `${Math.round(r.miles).toLocaleString()} of ${r.limit.toLocaleString()} mi`
    : `${Math.round(r.pct * 100)}% of ${r.limit.toLocaleString()} mi`
}
