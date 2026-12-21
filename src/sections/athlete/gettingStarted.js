// The Athlete page's "Getting started" checklist (CIQ-30): the few things that make the app
// useful on day one. A step is done when the rider's data says so (never stored), skipped when
// they chose Skip, and the card goes away once every step is done or skipped, or when hidden.
// Connecting is one step that opens Settings → Connections (CIQ-94), the one list of apps: done
// once Garmin, Strava or Whoop is connected, left out when the server can connect none of them.

export const STEPS = [
  { key: 'ftp',    title: 'Add your FTP',           why: 'Every TSS, zone and workout target is scored with it.', action: 'Add FTP' },
  { key: 'apps',   title: 'Connect your apps',      why: 'Garmin brings your rides, a wearable (optional) your recovery, Strava your gear and ride history, Google Calendar your busy times.', action: 'Connections' },
  { key: 'season', title: 'Set up your season',     why: 'Season dates and your A, B and C races.', action: 'Set up' },
  { key: 'bike',   title: 'Add your bike',          why: 'Tracks wear on chains, tyres and the rest.', action: 'Add bike' },
]

// While Strava is at its athlete limit (CIQ-140) the step doesn't mention it.
const APPS_WHY_NO_STRAVA = 'Garmin brings your rides, a wearable (optional) your recovery, Google Calendar your busy times.'

// state = { ftp, strava, whoop, garmin, season, races, bikes, seasonLoaded } where strava / whoop / garmin are the
// connection statuses ({ connected, configured } | undefined while checking), bikes a count (or
// null while loading) and seasonLoaded false while the season and races load → [{ ...step, done, skipped, checking }] for the steps that apply.
export function gettingStartedSteps(state, onboarding = {}) {
  const skipped = new Set(onboarding.skipped ?? [])
  // Skips saved before CIQ-94 named Strava and Whoop separately: both skipped = apps skipped.
  if (skipped.has('strava') && skipped.has('whoop')) skipped.add('apps')
  // garmin left out of state (older callers) counts as not set up, never as still checking.
  // Strava at its athlete limit (CIQ-140) can't be connected: count it as not set up, never missing.
  const stravaFull = Boolean(state.strava?.full && !state.strava.connected)
  const strava = stravaFull ? { connected: false, configured: false } : state.strava
  const apps = [strava, state.whoop, 'garmin' in state ? state.garmin : { connected: false, configured: false }]
  const done = {
    ftp: Boolean(state.ftp),
    apps: apps.some(a => a?.connected),
    season: Boolean(state.season) || (state.races?.length ?? 0) > 0,
    bike: (state.bikes ?? 0) > 0,
  }
  const checking = { apps: apps.some(a => a === undefined), bike: state.bikes == null, season: state.seasonLoaded === false }
  const noApps = apps.every(a => a && a.configured === false && !a.connected)
  return STEPS
    .filter(s => !(s.key === 'apps' && noApps))
    .map(s => ({ ...s, ...(s.key === 'apps' && stravaFull ? { why: APPS_WHY_NO_STRAVA } : {}), done: done[s.key], skipped: !done[s.key] && skipped.has(s.key), checking: Boolean(checking[s.key]) && !done[s.key] }))
}

// Show the card? Not once hidden, not when nothing is left to do, and not while anything is
// still loading: a step that's done but not yet known would flash up as to-do and vanish.
export function showGettingStarted(steps, onboarding = {}) {
  if (onboarding.hiddenAt) return false
  if (steps.some(s => s.checking)) return false
  return steps.some(s => !s.done && !s.skipped)
}

// The onboarding value after skipping a step, or hiding the card.
export const skipStep = (onboarding, key) => ({ ...onboarding, skipped: [...new Set([...(onboarding.skipped ?? []), key])] })
export const hideGettingStarted = (onboarding, now = new Date()) => ({ ...onboarding, hiddenAt: now.toISOString() })
