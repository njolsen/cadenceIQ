// The one place CadenceIQ scores training load. Used by the app and, through a dynamic
// import, by the API (server/*.cjs), so every screen scores the same ride the same way.
//
//   TSS = hours × IF² × 100,  IF (intensity factor) = normalized power / FTP
//
// Rides without power (or without an FTP) are estimated, flagged `tssEstimated: true`, and
// screens show them with a "~" so they're never mistaken for a measured score (CIQ-243):
//   from heart rate: hours × (avg HR ÷ threshold HR)² × 100 (`tssMethod: 'hr'`), when the ride
//     has heart rate and the rider has a threshold heart rate (profile, CIQ-211);
//   else from time: ESTIMATED_TSS_PER_HOUR an hour (`tssMethod: 'time'`).
// Measured rides are `tssMethod: 'power'`.

// Duration-only estimate: an hour of steady endurance riding (IF ≈ 0.72).
export const ESTIMATED_TSS_PER_HOUR = 52

// A ride at or above this IF counts as a hard day (≈ 70 TSS per hour).
export const HARD_RIDE_IF = 0.84

export function intensityFactor(power, ftp) {
  return power > 0 && ftp > 0 ? power / ftp : null
}

export function tssFromIF(seconds, intensity) {
  return (seconds / 3600) * intensity * intensity * 100
}

// Heart rate's intensity is capped here: a short ride's average can sit above threshold
// without the ride being harder than a full-gas hour.
export const HR_IF_MAX = 1.1
// Under this average heart rate the reading is taken as a dropout, not a ride.
export const MIN_RIDE_HR = 60

// How to score: an FTP (number or null), or { ftp, thresholdHr }. Lets callers that only ever
// had an FTP keep passing one.
export function scoringWith(value) {
  if (value != null && typeof value === 'object') return { ftp: value.ftp ?? null, thresholdHr: value.thresholdHr ?? null }
  return { ftp: value ?? null, thresholdHr: null }
}

// A completed ride. Pass normalized power when the source has it; average power is the
// fallback (it reads a little low for variable rides). avgHr + thresholdHr score a ride
// without power from heart rate. `ftp` may also be the scoring itself ({ ftp, thresholdHr }),
// so the server's ride mappers pass the rider's scoring through unchanged.
export function rideLoad({ seconds, normalizedPower, avgPower, ftp: given, avgHr = null, thresholdHr: hr = null }) {
  const scoring = scoringWith(given)
  const ftp = scoring.ftp
  const thresholdHr = hr ?? scoring.thresholdHr
  const intensity = intensityFactor(normalizedPower || avgPower, ftp)
  if (intensity != null) {
    return { tss: Math.round(tssFromIF(seconds, intensity)), intensityFactor: +intensity.toFixed(3), tssEstimated: false, tssMethod: 'power' }
  }
  if (avgHr >= MIN_RIDE_HR && thresholdHr > 0) {
    const hrIntensity = Math.min(avgHr / thresholdHr, HR_IF_MAX)
    return { tss: Math.round(tssFromIF(seconds, hrIntensity)), intensityFactor: null, tssEstimated: true, tssMethod: 'hr' }
  }
  return { tss: Math.round((seconds / 3600) * ESTIMATED_TSS_PER_HOUR), intensityFactor: null, tssEstimated: true, tssMethod: 'time' }
}

// How a ride's load was worked out, in words (the ride's detail, the calendar, the fitness card).
export const TSS_METHOD_TEXT = { power: 'from power', hr: 'estimated from heart rate', time: 'estimated from ride time' }

// A planned workout: segments of { minutes, ftpFraction }, each scored with the same formula.
export function plannedTss(segments) {
  return Math.round(segments.reduce((sum, s) => sum + tssFromIF(s.minutes * 60, s.ftpFraction), 0))
}

export function isHardRide(activity) {
  return !activity.tss_estimated && activity.intensity_factor >= HARD_RIDE_IF
}

// For display: measured scores as-is, estimates with a leading "~".
export function formatTss(tss, estimated) {
  return `${estimated ? '~' : ''}${Math.round(tss)}`
}

// How the estimated load in a set of rides was worked out (CIQ-243): counts of rides scored
// from heart rate and from time, and how many of the time ones had heart rate (a threshold
// heart rate would score those). Rides with no load are left out.
export function loadEstimates(rides) {
  const counts = { hr: 0, time: 0, timeWithHr: 0 }
  for (const r of rides ?? []) {
    if (!r?.tss_estimated || !(r.est_tss > 0)) continue
    if (r.tss_method === 'hr') counts.hr++
    else {
      counts.time++
      if (r.heart_rate > 0) counts.timeWithHr++
    }
  }
  return counts
}

const ridesText = n => `${n} ${n === 1 ? 'ride' : 'rides'}`

// One sentence for a fitness card, chart or day: which rides' load is estimated and how. null
// when every ride was measured from power.
export function estimateText(counts) {
  const { hr = 0, time = 0 } = counts ?? {}
  if (!hr && !time) return null
  if (hr && time) return `Load estimated for ${ridesText(hr + time)} without power: ${hr} from heart rate, ${time} from ride time.`
  return `Load estimated for ${ridesText(hr || time)} without power, from ${hr ? 'heart rate' : 'ride time'}.`
}

// What would make the estimate better: a threshold heart rate when rides with heart rate were
// scored from time. null otherwise.
export function estimateHint(counts) {
  return counts?.timeWithHr ? 'Add your threshold heart rate in your profile to score rides without power from heart rate.' : null
}

// A day's or a ride's estimate in a few words, for a calendar card's title. null when measured.
export function methodText(rides) {
  const c = loadEstimates(rides)
  if (c.hr && c.time) return 'Estimated from heart rate and ride time (no power data)'
  if (c.hr) return 'Estimated from heart rate (no power data)'
  if (c.time) return 'Estimated from ride time (no power data)'
  return null
}
