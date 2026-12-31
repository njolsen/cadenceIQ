// Garmin's API brand rules (CIQ-39 / CIQ-114): data from a Garmin device is labelled
// "Garmin <device model>" ("Garmin" when the model isn't known) next to the ride's title, and
// anything worked out partly from it says so (GARMIN_DERIVED). Pure, shared by every screen.
import { platformFromText, platformName } from './indoorPlatforms.js'
import { fromWahoo, wahooLabel, WAHOO_NAME } from './wahoo.js'

export const GARMIN_DERIVED = 'Insights derived in part from Garmin device-sourced data.'

// Did Garmin record this ride (it alone, or as one copy of a merged ride)?
export const fromGarmin = act => Boolean(act) && (act.source === 'garmin' || (act.sources ?? []).includes('garmin'))

// 'Garmin Edge 840' / 'Garmin', or null for a ride Garmin didn't record.
export const garminLabel = act => (fromGarmin(act) ? garminDevice(act) : null)

// An indoor platform's name in `device` is no Garmin model (CIQ-172): plain 'Garmin' then.
const garminDevice = act => (act?.device && !platformFromText(act.device) ? `Garmin ${act.device.replace(/^garmin\s+/i, '')}` : 'Garmin')

// Any ride in a list (or a { date: [rides] } map) partly from Garmin.
export function usesGarmin(rides) {
  const list = Array.isArray(rides) ? rides : Object.values(rides ?? {}).flat()
  return list.some(fromGarmin)
}

// A source's name as shown under a ride's title.
export function sourceLabel(src, act) {
  if (src === 'zwift')  return 'Zwift'
  if (src === 'cadenceiq') return 'Ridden in CadenceIQ' // CIQ-200
  const platform = platformName(platformFromText(act?.device)) // MyWhoosh, Rouvy… (CIQ-172)
  // A ride an indoor app synced to Garmin Connect (CIQ-128): the app recorded it, Garmin carried it.
  if (src === 'garmin') return platform ? `${platform} (via Garmin Connect)` : act?.sport_type === 'virtual_ride' ? 'Zwift (via Garmin Connect)' : garminDevice(act)
  if (src === 'whoop')  return 'Whoop'
  if (src === 'wahoo')  return WAHOO_NAME // CIQ-255
  if (src === 'strava') return platform ? `${platform} (via Strava)` : act?.sport_type === 'virtual_ride' ? 'Zwift (via Strava)' : 'Strava' // CIQ-120
  if (src === 'upload') return platform ? `Uploaded .fit (${platform})` : 'Uploaded .fit'
  return src ?? 'Unknown'
}

// Every source that recorded a ride, e.g. "Zwift + Garmin Edge 840 + Whoop".
export const sourcesLabel = act => (act?.sources ?? [act?.source]).map(src => sourceLabel(src, act)).join(' + ')

// An activities row for the data export, with the attribution beside a Garmin or Wahoo row (CIQ-255).
export function exportRow(r) {
  if (r.source === 'garmin') return { ...r, attribution: garminLabel(r) }
  if (fromWahoo(r)) return { ...r, attribution: wahooLabel(r) }
  return r
}
