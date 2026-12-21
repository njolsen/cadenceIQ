'use strict'

// How many riders Strava lets CadenceIQ connect (CIQ-140). A new Strava API app starts with a
// capacity of 1 connected athlete until Strava reviews it (CIQ-139), and Strava shows "Limit of
// connected athletes exceeded" on its own page, so the app can't catch it after the fact. The
// owner copies the capacity from Strava's "My API Application" page into STRAVA_ATHLETE_LIMIT;
// once that many riders are connected, riders who aren't get the alternatives instead of Connect.
// Unset (or not a whole number above 0) = no limit known: Connect shows, with a note.

function athleteLimit(env = process.env) {
  const n = Number(env.STRAVA_ATHLETE_LIMIT)
  return Number.isInteger(n) && n > 0 ? n : null
}

// Riders with a Strava connection: integration_tokens rows (service key). Rows are written only
// after Strava hands over the tokens (connectStrava()), so an abandoned or failed connect never
// counts. null without the service key (local, session-file mode): nothing to count.
async function stravaConnections(db) {
  if (!db) return null
  const { count, error } = await db.from('integration_tokens')
    .select('user_id', { count: 'exact', head: true }).eq('provider', 'strava')
  if (error) throw new Error(`Couldn't count Strava connections (${error.message})`)
  return count ?? 0
}

// → { limit, used, full }. full only when both are known and the limit is reached.
async function stravaCapacity(db, env = process.env) {
  const limit = athleteLimit(env)
  const used = await stravaConnections(db)
  return { limit, used, full: limit != null && used != null && used >= limit }
}

// Riders who asked to be told when Strava opens (profiles.onboarding.stravaWaitlistAt).
async function stravaWaiting(db) {
  if (!db) return null
  const { count, error } = await db.from('profiles')
    .select('id', { count: 'exact', head: true }).not('onboarding->stravaWaitlistAt', 'is', null)
  if (error) throw new Error(`Couldn't count riders waiting for Strava (${error.message})`)
  return count ?? 0
}

const STRAVA_FULL = 'Strava isn\'t taking new riders for CadenceIQ yet'

module.exports = { athleteLimit, stravaConnections, stravaCapacity, stravaWaiting, STRAVA_FULL }
