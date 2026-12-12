// Strava's API agreement and brand guidelines (CIQ-40, docs/strava-terms.md).

// A ride that came from Strava links back to it. The guidelines want the words
// "View on Strava" exactly, shown as a link (bold or underlined).
export const VIEW_ON_STRAVA = 'View on Strava'

// The Strava activity behind a ride, also when it was merged into a ride from another
// source (mergeActivities keeps the folded ids in merged_ids). Ids are 'strava_<id>'.
export function stravaActivityUrl(act) {
  const ids = [act?.id, ...(act?.merged_ids ?? [])]
  const id = ids.map(String).find(x => /^strava_\d+$/.test(x))
  return id ? `https://www.strava.com/activities/${id.slice('strava_'.length)}` : null
}
