// The one place CadenceIQ scores training load. Used by the app and, through a dynamic
// import, by the API (server/*.cjs), so every screen scores the same ride the same way.
//
//   TSS = hours × IF² × 100,  IF (intensity factor) = normalized power / FTP
//
// Rides without power get a duration-only estimate, flagged `tssEstimated: true`, and
// screens show it with a "~" so it's never mistaken for a measured score.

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

// A completed ride. Pass normalized power when the source has it; average power is the
// fallback (it reads a little low for variable rides).
export function rideLoad({ seconds, normalizedPower, avgPower, ftp }) {
  const intensity = intensityFactor(normalizedPower || avgPower, ftp)
  if (intensity == null) {
    return { tss: Math.round((seconds / 3600) * ESTIMATED_TSS_PER_HOUR), intensityFactor: null, tssEstimated: true }
  }
  return { tss: Math.round(tssFromIF(seconds, intensity)), intensityFactor: +intensity.toFixed(3), tssEstimated: false }
}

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
