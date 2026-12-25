// The garage's rows → the app's shapes (bikes, components, the rides that count on them), shared by
// services/garageApi.js and the nightly job's parts email (server/partsDigest.cjs, CIQ-91), so both
// read the garage the same way. The screen works in miles; the database stores metres. Pure.

export const M_PER_MI = 1609.344
export const BIKE_COLUMNS = 'id, name, category, purchased_on, base_distance_m, groupset, wheelset, retired_on, strava_gear_id, photo_path, default_outdoor, default_indoor'
export const COMP_COLUMNS = 'id, bike_id, name, installed_on, installed_with_bike, base_distance_m, limit_m, note'
// Saved bike rides: cycling, or naming a Strava bike or a picked bike (CIQ-118).
export const RIDE_COLUMNS = 'source, external_id, bike_id, gear_external_id, date, start_time, distance_m, sport, sport_type, ' +
  'trainer, moving_time_s, elevation_gain_m, avg_power, normalized_power, avg_hr, strava_id:raw->strava->>activityId'
export const RIDE_FILTER = 'sport.eq.cycling,gear_external_id.not.is.null,bike_id.not.is.null'

export const toM = mi => Math.round((Number(mi) || 0) * M_PER_MI * 10) / 10
export const toMi = m => Math.round(((Number(m) || 0) / M_PER_MI) * 100) / 100 // 2 decimals, so km typed by a metric rider round-trip (CIQ-132)

export const bikeFromRow = r => ({
  id: r.id, name: r.name, type: r.category, purchasedOn: r.purchased_on ?? '',
  miles: toMi(r.base_distance_m), groupset: r.groupset ?? null, wheelset: r.wheelset ?? null,
  retiredOn: r.retired_on ?? null, stravaGearId: r.strava_gear_id ?? null, photoPath: r.photo_path ?? null,
  defaultOutdoor: r.default_outdoor === true, defaultIndoor: r.default_indoor === true,
})

export const compFromRow = r => ({
  id: r.id, bikeId: r.bike_id, name: r.name, miles: toMi(r.base_distance_m),
  limit: r.limit_m == null ? null : toMi(r.limit_m), lastReplaced: r.installed_on ?? '',
  installedWithBike: Boolean(r.installed_with_bike), note: r.note ?? '',
})

export function groupByBike(rows, map) {
  const out = {}
  for (const r of rows) (out[r.bike_id] ??= []).push(map(r))
  return out
}

// What serviceReminders() reads: { bikes, components: { bikeId: [...] }, rideRows }. Retired
// components are left out.
export const garageFromRows = ({ bikes = [], components = [], rideRows = [] }) => ({
  bikes: bikes.map(bikeFromRow),
  components: groupByBike(components.filter(c => !c.retired_on), compFromRow),
  rideRows,
})
