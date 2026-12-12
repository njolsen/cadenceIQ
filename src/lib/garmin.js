// Garmin's API brand rules (CIQ-39 / CIQ-114): data from a Garmin device is labelled
// "Garmin <device model>" ("Garmin" when the model isn't known) next to the ride's title, and
// anything worked out partly from it says so (GARMIN_DERIVED). Pure, shared by every screen.

export const GARMIN_DERIVED = 'Insights derived in part from Garmin device-sourced data.'

// Did Garmin record this ride (it alone, or as one copy of a merged ride)?
export const fromGarmin = act => Boolean(act) && (act.source === 'garmin' || (act.sources ?? []).includes('garmin'))

// 'Garmin Edge 840' / 'Garmin', or null for a ride Garmin didn't record.
export const garminLabel = act => (fromGarmin(act) ? (act.device ? `Garmin ${act.device}` : 'Garmin') : null)

// Any ride in a list (or a { date: [rides] } map) partly from Garmin.
export function usesGarmin(rides) {
  const list = Array.isArray(rides) ? rides : Object.values(rides ?? {}).flat()
  return list.some(fromGarmin)
}

// A source's name as shown under a ride's title.
export function sourceLabel(src, act) {
  if (src === 'zwift')  return 'Zwift'
  if (src === 'garmin') return act?.device ? `Garmin ${act.device}` : 'Garmin'
  if (src === 'whoop')  return 'Whoop'
  if (src === 'strava') return act?.sport_type === 'virtual_ride' ? 'Zwift (via Strava)' : 'Strava' // CIQ-120
  if (src === 'upload') return 'Uploaded .fit'
  return src ?? 'Unknown'
}

// Every source that recorded a ride, e.g. "Zwift + Garmin Edge 840 + Whoop".
export const sourcesLabel = act => (act?.sources ?? [act?.source]).map(src => sourceLabel(src, act)).join(' + ')

// An activities row for the data export, with the attribution beside a Garmin row.
export const exportRow = r => (r.source === 'garmin' ? { ...r, attribution: garminLabel(r) } : r)
