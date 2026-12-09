// An activity from the API (api/strava.cjs mapActivity) → an `activities` row.
// Pure, no imports: used by the app (services/stravaApi.js) and the sync job (api/jobs/sync.cjs).

const nullIfZero = v => (v ? v : null)

export function stravaActivityRow(userId, a) {
  return {
    user_id:          userId,
    source:           'strava',
    external_id:      a.external_id,
    name:             a.name,
    sport:            a.sport,
    sport_type:       a.sport_type,
    start_time:       a.start_time,
    date:             a.date,
    moving_time_s:    a.moving_time_s,
    elapsed_time_s:   a.elapsed_time_s,
    distance_m:       a.distance_m ? Math.round(a.distance_m * 10) / 10 : null,
    elevation_gain_m: a.elevation_m ? Math.round(a.elevation_m * 10) / 10 : null,
    calories:         nullIfZero(a.calories),
    avg_cadence:      nullIfZero(a.cadence),
    avg_hr:           nullIfZero(a.heart_rate),
    max_hr:           nullIfZero(a.max_hr),
    avg_power:        nullIfZero(a.avg_power),
    normalized_power: nullIfZero(a.normalized_power),
    intensity_factor: a.intensity_factor ?? null,
    tss:              a.est_tss ?? null,
    tss_estimated:    a.tss_estimated,
    gear_external_id: a.gear_id,
  }
}
