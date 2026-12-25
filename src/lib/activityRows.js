import { rideLoad } from './tss.js'
import { cleanEfforts } from './bestEfforts.js'

// Activities between the API shape and `activities` rows. Pure: used by the app
// (services/ridesApi.js, services/stravaApi.js) and the sync job (server/jobs/sync.cjs).
//
// API shape (server/fit.cjs, whoop.cjs, strava.cjs): { id, source, external_id, name,
//   sport, sport_type, date, start_time, moving_time_s, distance_mi | distance_m,
//   elevation_ft | elevation_m, heart_rate, max_hr, cadence, calories, avg_power,
//   normalized_power, est_tss, tss_estimated, intensity_factor, strain, gear_id, trainer, device,
//   best_efforts (CIQ-146: only rides read from samples; left out of the row when there are none),
//   route (CIQ-247: an encoded polyline, outdoor rides read from GPS positions; left out likewise),
//   series (CIQ-248: the chart series of a ride read from a file, lib/rideSeries.js; saved, never read back by the screens), ... }

const M_PER_MI = 1609.344
const FT_PER_M = 3.28084
const nullIfZero = v => (v ? v : null)
const round1 = v => Math.round(v * 10) / 10

export function activityRow(userId, a) {
  const distanceM  = a.distance_m ?? (a.distance_mi ? a.distance_mi * M_PER_MI : 0)
  const elevationM = a.elevation_m ?? (a.elevation_ft ? a.elevation_ft / FT_PER_M : 0)
  return {
    user_id:          userId,
    source:           a.source,
    external_id:      a.external_id ?? String(a.id).slice(a.source.length + 1), // 'upload_<ms>' → '<ms>'
    name:             a.name ?? null,
    sport:            a.sport || 'cycling',
    sport_type:       a.sport_type ?? null,
    // start_time is required; an activity without one gets noon UTC that day.
    start_time:       a.start_time ?? `${a.date}T12:00:00Z`,
    date:             a.date,
    moving_time_s:    a.moving_time_s ?? null,
    elapsed_time_s:   a.elapsed_time_s ?? null,
    distance_m:       distanceM ? round1(distanceM) : null,
    elevation_gain_m: elevationM ? round1(elevationM) : null,
    calories:         nullIfZero(a.calories),
    avg_cadence:      nullIfZero(a.cadence),
    avg_hr:           nullIfZero(a.heart_rate),
    max_hr:           nullIfZero(a.max_hr),
    avg_power:        nullIfZero(a.avg_power),
    normalized_power: nullIfZero(a.normalized_power),
    intensity_factor: a.intensity_factor ?? null,
    tss:              a.est_tss ?? null,
    tss_estimated:    a.tss_estimated ?? true,
    gear_external_id: a.gear_id ?? null,
    trainer:          a.trainer ?? null,
    strain:           a.strain ?? null,
    device:           a.device ?? null,
    ...(cleanEfforts(a.best_efforts) ? { best_efforts: cleanEfforts(a.best_efforts) } : {}),
    ...(a.route && a.source !== 'strava' ? { route: a.route } : {}),
    ...(a.series && a.source !== 'strava' ? { series: a.series } : {}),
  }
}

// Rows to upsert together: a bulk upsert blanks a column that only some rows name, so rows are
// grouped by which of the optional columns they carry, and a push without samples or positions
// never blanks what an earlier one kept.
export function upsertBatches(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = `${'best_efforts' in row} ${'route' in row} ${'series' in row}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...groups.values()]
}

export const stravaActivityRow = (userId, a) => activityRow(userId, { ...a, source: 'strava' })

// Columns rowToActivity needs.
export const ACTIVITY_COLUMNS = 'id, source, external_id, name, sport, sport_type, start_time, date, moving_time_s, ' +
  'distance_m, elevation_gain_m, calories, avg_cadence, avg_hr, max_hr, avg_power, normalized_power, strain, device, ' +
  'trainer, gear_external_id, bike_id, best_efforts, samples_path, workout_id:raw->workout->>id, strava_id:raw->strava->>activityId'

function fmtTime(s) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m`
}

// The screens' rides also carry the route; the nightly job and the coach's lookups don't read it.
export const RIDE_SCREEN_COLUMNS = `${ACTIVITY_COLUMNS}, route`

// A saved row → the API shape the screens use, scored at the athlete's current FTP (so an
// FTP change rescores every ride, exactly as the API would: same rideLoad()). `scoring` is
// the FTP or { ftp, thresholdHr }: a ride without power is scored from its heart rate at
// the threshold heart rate, else from its time (CIQ-243, `tss_method`).
export function rowToActivity(r, scoring) {
  const seconds = r.moving_time_s || 0
  const load = rideLoad({ seconds, normalizedPower: r.normalized_power, avgPower: r.avg_power, ftp: scoring, avgHr: r.avg_hr })
  return {
    id:               `${r.source}_${r.external_id}`,
    source:           r.source,
    name:             r.name,
    sport:            r.sport,
    sport_type:       r.sport_type,
    date:             r.date,
    start_time:       r.start_time,
    moving_time_s:    seconds,
    duration:         fmtTime(seconds),
    distance_mi:      r.distance_m ? +(r.distance_m / M_PER_MI).toFixed(1) : 0,
    elevation_ft:     r.elevation_gain_m ? Math.round(r.elevation_gain_m * FT_PER_M) : 0,
    calories:         r.calories ?? 0,
    cadence:          r.avg_cadence ?? 0,
    heart_rate:       r.avg_hr ?? 0,
    max_hr:           r.max_hr ?? 0,
    avg_power:        r.avg_power ?? 0,
    normalized_power: r.normalized_power ?? 0,
    strain:           r.strain != null ? Number(r.strain) : null,
    device:           r.device ?? null, // the recording device's model (Garmin rides, CIQ-39)
    trainer:          r.trainer ?? null,
    gear_external_id: r.gear_external_id ?? null, // Strava's bike id (CIQ-22)
    bike_id:          r.bike_id ?? null,          // the bike the rider picked for this ride (CIQ-118)
    best_efforts:     cleanEfforts(r.best_efforts), // best 1 / 5 / 8 / 20 min power (CIQ-146)
    route:            r.route ?? null,             // where it went (CIQ-247, lib/route.js)
    samples_path:     r.samples_path ?? null,      // a CadenceIQ ride's recording (CIQ-200)
    workout_id:       r.workout_id ?? null,        // the planned workout it was ridden from (CIQ-210)
    est_tss:          load.tss,
    tss_estimated:    load.tssEstimated,
    tss_method:       load.tssMethod,
    intensity_factor: load.intensityFactor,
    strava_id:        r.strava_id ?? null,         // the Strava activity made from this ride (CIQ-208)
  }
}
