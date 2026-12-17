// Indoor platforms (CIQ-172): which app recorded an indoor ride. Pure, no other imports: used by
// the browser, mergeActivities (also loaded by the API) and the server's ride mapping.
//
// None of these has a public API, so their rides arrive through what the rider already connects,
// and are recognised by what they carry:
//   - a .fit file (uploaded, or Zwift's folder): the file's manufacturer (FIT profile names);
//   - Strava (MyWhoosh, Rouvy and Zwift sync there): the upload's file name or the device name;
//   - Garmin Connect (Rouvy and Zwift sync there): the device name Garmin sends, else a Garmin
//     virtual ride is Zwift's (CIQ-128).
// A recognised ride is kept in `activities.device` as the platform's name, and is the record for
// that indoor ride whichever copy it came in (lib/mergeActivities.js).

export const PLATFORMS = [
  { key: 'zwift',    name: 'Zwift',    fit: ['zwift'],           match: /zwift/i },
  { key: 'mywhoosh', name: 'MyWhoosh', fit: ['mywhoosh'],        match: /my[\s_-]?whoosh/i },
  // Rouvy writes its files as VirtualTraining, its earlier name.
  { key: 'rouvy',    name: 'Rouvy',    fit: ['virtualtraining'], match: /rouvy|virtual[\s_-]?training/i },
]

const byKey = Object.fromEntries(PLATFORMS.map(p => [p.key, p]))

export const platformName = key => byKey[key]?.name ?? null

// A .fit file's manufacturer ('mywhoosh', or its number when the parser doesn't know it) → key.
export function platformFromFit(manufacturer) {
  const m = String(manufacturer ?? '').toLowerCase()
  return PLATFORMS.find(p => p.fit.includes(m))?.key ?? null
}

// The first platform named in any of these texts (device names, file names) → key.
export function platformFromText(...texts) {
  for (const text of texts) {
    if (typeof text !== 'string' || !text) continue
    const hit = PLATFORMS.find(p => p.match.test(text))
    if (hit) return hit.key
  }
  return null
}

// The platform that recorded a ride (or one copy of it), or null.
export function platformOf(act) {
  if (!act) return null
  if (act.source === 'zwift') return 'zwift'
  const named = platformFromText(act.device)
  if (named) return named
  // Garmin calls a ride another app recorded a virtual ride; one that names no platform is
  // Zwift's, synced to Garmin Connect (CIQ-128). A Garmin on a trainer is indoor_cycling.
  return act.source === 'garmin' && act.sport_type === 'virtual_ride' ? 'zwift' : null
}
