import { bikeLinked } from '../../lib/rideBikes'
import { KM_PER_MI } from '../../lib/units'

// Did that upgrade make me faster? (CIQ-38, reworked as a guided test in CIQ-195): the garage's
// equipment changes to test, and speed in the rider's units. The test itself is upgradeTest.js;
// ordinary rides are never judged (route, wind and fitness move them more than a part).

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

// Speed in the profile's units (the garage works in miles unless the profile is metric).
export function speedIn(kmh, units) {
  if (kmh == null) return null
  return units === 'metric' ? kmh : kmh / KM_PER_MI
}
export const speedUnit = units => (units === 'metric' ? 'km/h' : 'mph')
