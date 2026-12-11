// The Athlete page's "Getting started" checklist (CIQ-30): the few things that make the app
// useful on day one. A step is done when the rider's data says so (never stored), skipped when
// they chose Skip, and the card goes away once every step is done or skipped, or when hidden.
// Strava / Whoop steps only appear when the server can connect them (configured).

export const STEPS = [
  { key: 'ftp',    title: 'Add your FTP',           why: 'Every TSS, zone and workout target is scored with it.', action: 'Add FTP' },
  { key: 'strava', title: 'Connect Strava',         why: 'Brings in your rides, Garmin and Zwift ones too, for the last 2 years.', action: 'Connect' },
  { key: 'whoop',  title: 'Connect Whoop',          why: 'Recovery, HRV and sleep feed your daily readiness.', action: 'Connect' },
  { key: 'season', title: 'Set up your season',     why: 'Season dates and your A, B and C races.', action: 'Set up' },
  { key: 'bike',   title: 'Add your bike',          why: 'Tracks wear on chains, tyres and the rest.', action: 'Add bike' },
]

// state = { ftp, strava, whoop, season, races, bikes } where strava / whoop are the connection
// statuses ({ connected, configured } | undefined while checking) and bikes a count (or null
// while loading) → [{ ...step, done, skipped, checking }] for the steps that apply.
export function gettingStartedSteps(state, onboarding = {}) {
  const skipped = new Set(onboarding.skipped ?? [])
  const done = {
    ftp: Boolean(state.ftp),
    strava: Boolean(state.strava?.connected),
    whoop: Boolean(state.whoop?.connected),
    season: Boolean(state.season) || (state.races?.length ?? 0) > 0,
    bike: (state.bikes ?? 0) > 0,
  }
  const checking = { strava: state.strava === undefined, whoop: state.whoop === undefined, bike: state.bikes == null }
  return STEPS
    .filter(s => !((s.key === 'strava' || s.key === 'whoop') && state[s.key] && state[s.key].configured === false && !state[s.key].connected))
    .map(s => ({ ...s, done: done[s.key], skipped: !done[s.key] && skipped.has(s.key), checking: Boolean(checking[s.key]) && !done[s.key] }))
}

// Show the card? Not once hidden, and not when nothing is left to do.
export function showGettingStarted(steps, onboarding = {}) {
  if (onboarding.hiddenAt) return false
  return steps.some(s => !s.done && !s.skipped)
}

// The onboarding value after skipping a step, or hiding the card.
export const skipStep = (onboarding, key) => ({ ...onboarding, skipped: [...new Set([...(onboarding.skipped ?? []), key])] })
export const hideGettingStarted = (onboarding, now = new Date()) => ({ ...onboarding, hiddenAt: now.toISOString() })
