import { mergeActivities } from './mergeActivities.js'

// Which bike each ride was on (CIQ-118), the one rule for component wear, service reminders
// and Did that upgrade make me faster?. For one ride (every saved copy of it: a Garmin ride
// and its Strava copy are one ride), in order:
//   1. the bike the rider picked for it (activities.bike_id, on any copy),
//   2. the bike linked to its Strava gear (bikes.strava_gear_id, CIQ-22); a gear id that no
//      bike is linked to means Strava says it was another bike, so it counts on none,
//   3. the rider's default bike for its kind (indoor / outdoor) that was owned that day.
// Only cycling counts for the default; a run or a Whoop-only workout is on no bike.
// Bikes: the garage's shape ({ id, stravaGearId, defaultOutdoor, defaultIndoor, purchasedOn, retiredOn }).

const gearOf = r => r.gear_external_id ?? r.gear_id ?? null

export const isIndoor = r => r.trainer === true || r.sport_type === 'virtual_ride' || r.source === 'zwift'

// A bike whose rides are counted (rather than estimated from its odometer).
export const bikeLinked = b => Boolean(b?.stravaGearId || b?.defaultOutdoor || b?.defaultIndoor)

const ownedOn = (b, date) => (!b.purchasedOn || !date || b.purchasedOn <= date) && (!b.retiredOn || !date || b.retiredOn >= date)

// copies: one ride's saved rows (or one merged activity) → { bikeId, how: 'chosen' | 'strava' | 'default' } | null
export function bikeFor(copies, bikes) {
  const chosen = copies.find(c => c.bike_id && bikes.some(b => b.id === c.bike_id))
  if (chosen) return { bikeId: chosen.bike_id, how: 'chosen' }
  const gears = copies.map(gearOf).filter(Boolean)
  for (const g of gears) {
    const bike = bikes.find(b => b.stravaGearId === g)
    if (bike) return { bikeId: bike.id, how: 'strava' }
  }
  if (gears.length || !copies.some(c => c.sport === 'cycling' || c.sport_type === 'virtual_ride')) return null
  const indoor = copies.some(isIndoor)
  const date = copies[0]?.date
  const bike = bikes.find(b => (indoor ? b.defaultIndoor : b.defaultOutdoor) && ownedOn(b, date))
  return bike ? { bikeId: bike.id, how: 'default' } : null
}

const num = v => Number(v) || 0

// Saved activities rows → one entry per ride (copies merged as everywhere else), each the
// best copy's row plus { bikeId, how, indoor, copies: ['<source>_<external_id>'] }; the
// distance is the longest copy's, missing heart rate and climbing come from another copy.
export function assignRides(rows, bikes) {
  const acts = rows.map(r => ({ ...r, id: `${r.source}_${r.external_id}`, heart_rate: num(r.avg_hr), avg_power: num(r.avg_power) }))
  const byId = new Map(acts.map(a => [a.id, a]))
  return mergeActivities(acts).map(m => {
    const primary = byId.get(m.id)
    const copies = [primary, ...(m.merged_ids ?? []).map(id => byId.get(id))]
    const who = bikeFor(copies, bikes)
    const fill = key => primary[key] ?? copies.find(c => c[key] != null)?.[key] ?? null
    return {
      ...primary,
      distance_m: Math.max(...copies.map(c => num(c.distance_m))) || null,
      elevation_gain_m: fill('elevation_gain_m'),
      avg_hr: primary.avg_hr || copies.find(c => c.avg_hr)?.avg_hr || null,
      indoor: copies.some(isIndoor),
      bikeId: who?.bikeId ?? null,
      how: who?.how ?? null,
      copies: copies.map(c => c.id),
    }
  })
}

// assignRides() → { bikeId: [{ date, miles, indoor }] }, what componentWear() counts.
const M_PER_MI = 1609.344
export function ridesByBike(assigned) {
  const out = {}
  for (const r of assigned) {
    if (!r.bikeId || !r.date) continue
    ;(out[r.bikeId] ??= []).push({ date: r.date, miles: num(r.distance_m) / M_PER_MI, indoor: r.indoor })
  }
  return out
}
