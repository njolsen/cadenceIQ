// Pure: used by the browser (rides read from the database) and the API. Its one import is pure too.
//
// One ride recorded by several sources (Zwift + a Garmin head unit + a Whoop strap)
// becomes one activity, so its training load is counted once everywhere.
//
// Two activities are the same ride when they come from different sources, start
// within START_WINDOW of each other and overlap for most of the longer one. A CadenceIQ
// ride and the Strava activity made from it (`strava_id`, CIQ-208) are the same ride
// whatever their times say.
// Activities without a start time are never merged. Two activities from the same
// source are never merged: those are separate rides.
//
// One source of truth per kind of data (CIQ-120), so sources never overlap:
//   - outdoor rides: the device that recorded them (Garmin or Wahoo, CIQ-149), or a file the rider uploaded;
//   - indoor rides: a ride recorded in CadenceIQ itself (CIQ-200: it held the trainer, so it's the
//     record ahead of any copy also sent to Garmin, Strava or a platform), else the indoor platform (Zwift, MyWhoosh, Rouvy: lib/indoorPlatforms.js, CIQ-172),
//     whichever copy names it (Zwift's folder or a .fit upload, then Garmin, then Strava); a Garmin
//     or Strava "virtual ride" that names no platform is taken as Zwift's (synced to Garmin Connect,
//     CIQ-128, or Strava); then whatever else recorded it;
//   - health (calories, strain): the wearable (Whoop). A wearable never makes a ride of its own:
//     a Whoop workout with no ride from a ride source is dropped, and one that matches a ride
//     only lends it calories and strain;
//   - Strava: history. A Strava-only outdoor ride counts only before the rider's first outdoor ride
//     from an outdoor device (Garmin pushes have no history); after that the device is the record.

import { platformOf } from './indoorPlatforms.js'

const START_WINDOW_MS = 15 * 60 * 1000
const MIN_OVERLAP     = 0.6   // share of the longer activity's duration

export const WEARABLES = ['whoop']
const OUTDOOR_DEVICES  = ['garmin', 'wahoo']
// Which copy of a ride is the record, by kind of ride.
const OUTDOOR_ORDER = ['garmin', 'wahoo', 'upload', 'zwift', 'strava']
const INDOOR_ORDER  = ['zwift', 'strava', 'upload', 'garmin', 'wahoo']
// Among the copies that name the indoor platform (CIQ-172): Strava last, since it's only a carrier.
const PLATFORM_ORDER = ['zwift', 'upload', 'garmin', 'wahoo', 'strava']

// Ride fields the record takes from another ride source when it has none of its own.
const FILL_FIELDS = ['heart_rate', 'max_hr', 'distance_mi', 'elevation_ft', 'cadence', 'device',
  'bike_id', 'gear_external_id', 'gear_id', // which bike: lib/rideBikes.js
  'best_efforts', // best power from another copy's samples (CIQ-146)
  'route'] // where it went, from another copy's positions (CIQ-247)
// Health fields: the wearable's value wins.
const HEALTH_FIELDS = ['calories', 'strain']

export const isWearable = act => WEARABLES.includes(act.source)
export const isIndoorRide = act => act.source === 'zwift' || act.sport_type === 'virtual_ride' || act.trainer === true || platformOf(act) != null

function interval(act) {
  if (!act.start_time) return null
  const start = new Date(act.start_time).getTime()
  if (!Number.isFinite(start)) return null
  return { start, end: start + (act.moving_time_s || 0) * 1000 }
}

export function sameRide(a, b) {
  const ia = interval(a), ib = interval(b)
  if (!ia || !ib) return false
  if (Math.abs(ia.start - ib.start) > START_WINDOW_MS) return false
  const longer = Math.max(ia.end - ia.start, ib.end - ib.start)
  if (longer <= 0) return false
  const overlap = Math.min(ia.end, ib.end) - Math.max(ia.start, ib.start)
  return overlap / longer >= MIN_OVERLAP
}

// Is `b` the Strava activity CadenceIQ made by sending ride `a` there (CIQ-208)?
const sentAs = (a, b) => a.source === 'cadenceiq' && !!a.strava_id && b.source === 'strava' && b.id === `strava_${a.strava_id}`

function rank(order, act) {
  const i = order.indexOf(act.source)
  return i === -1 ? order.length : i
}

// Indoor: CadenceIQ's own recording first (CIQ-200), then a copy that names its platform, then the rest.
function indoorRank(act) {
  if (act.source === 'cadenceiq') return -1
  return platformOf(act) ? rank(PLATFORM_ORDER, act) : PLATFORM_ORDER.length + 1 + rank(INDOOR_ORDER, act)
}

const isMissing = v => v == null || v === 0 || v === ''

function combine(group) {
  const rides = group.filter(a => !isWearable(a))
  const wearables = group.filter(isWearable)
  if (!rides.length) return { ...group[0], sources: group.map(a => a.source) } // wearables only: dropped below
  const byRank = rides.some(isIndoorRide) ? indoorRank : act => rank(OUTDOOR_ORDER, act)
  const [primary, ...others] = [...rides].sort((a, b) => byRank(a) - byRank(b))
  const merged = { ...primary }
  for (const field of FILL_FIELDS) {
    if (!isMissing(merged[field])) continue
    const donor = others.find(a => !isMissing(a[field]))
    if (donor) merged[field] = donor[field]
  }
  for (const field of HEALTH_FIELDS) {
    const worn = wearables.find(a => !isMissing(a[field]))
    if (worn) merged[field] = worn[field]
  }
  merged.sources    = [primary, ...others, ...wearables].map(a => a.source)
  merged.merged_ids = [...others, ...wearables].map(a => a.id)
  return merged
}

// The first day an outdoor device recorded an outdoor ride; Strava-only outdoor rides from then on
// are left out. An indoor ride from Garmin (a Zwift ride synced there, CIQ-128) doesn't count.
function deviceStart(activities) {
  const dates = activities.filter(a => OUTDOOR_DEVICES.includes(a.source) && a.date && !isIndoorRide(a)).map(a => a.date)
  return dates.length ? dates.reduce((m, d) => (d < m ? d : m)) : null
}

function isRecord(ride, from) {
  if (ride.sources.every(src => WEARABLES.includes(src))) return false
  if (from && ride.sources.length === 1 && ride.source === 'strava' && !isIndoorRide(ride) && ride.date >= from) return false
  return true
}

// Returns a new list in which each ride appears once. Every activity carries
// `sources` (its own source alone when nothing was merged into it). The kept
// activity's id, source and TSS are the primary's, so load is never added twice.
export function mergeActivities(activities) {
  const timed   = activities.filter(a => interval(a)).sort((a, b) => interval(a).start - interval(b).start)
  const untimed = activities.filter(a => !interval(a))

  // Rides sent to Strava are paired first, so another copy can match either half.
  const groups = []
  for (const act of timed) {
    const copy = timed.find(b => sentAs(act, b))
    if (copy) groups.push([act, copy])
  }
  const paired = new Set(groups.flat())
  for (const act of timed.filter(a => !paired.has(a))) {
    const group = groups.find(g => !g.some(m => m.source === act.source) && g.some(m => sameRide(m, act)))
    if (group) group.push(act)
    else groups.push([act])
  }

  const from = deviceStart(activities)
  return [
    ...groups.map(g => (g.length === 1 ? { ...g[0], sources: [g[0].source] } : combine(g))),
    ...untimed.map(a => ({ ...a, sources: [a.source] })),
  ].filter(r => isRecord(r, from))
}

