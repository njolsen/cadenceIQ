'use strict'

// Strava extras (CIQ-117): the segment results only Strava has (PRs, KOM / QOM and top 10s,
// Local Legends) on a ride's Strava copy. Ride data itself comes from the devices (CIQ-120);
// this is shown next to it, in the ride's detail.
//
// Strava's limits are 100 requests / 15 min and 1,000 a day, so: one detailed-activity call
// per ride, only when the rider opens it, only for rides from the last RECENT_DAYS, and the
// answer is kept on the ride's Strava row (activities.strava_extras). That row goes with the
// rest of the rider's Strava data on disconnect, a deauthorization or a delete at Strava
// (deleteStravaRides), and the AI coach never reads Strava rows (CIQ-40).

const { stravaFetch, currentRider } = require('./strava.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')

const RECENT_DAYS  = 90                    // older rides: no call to Strava
const SETTLE_MS    = 24 * 3600 * 1000      // Strava ranks a new ride's efforts after upload
const RECHECK_MS   = 60 * 60 * 1000        // ...so a fetch within that day is retried hourly
const MAX_EFFORTS  = 20
const DAY_MS       = 24 * 3600 * 1000

// Local server without a database: one rider, kept in memory.
const memory = new Map() // strava id → extras

// A Strava detailed activity → what we keep: only efforts worth a badge.
function notableEfforts(detail) {
  const efforts = (detail?.segment_efforts ?? [])
    .filter(e => !e.hidden)
    .map(e => {
      const achievements = e.achievements ?? []
      return {
        id:          String(e.id),
        segmentId:   e.segment?.id != null ? String(e.segment.id) : null,
        name:        String(e.name || e.segment?.name || 'Segment').slice(0, 120),
        elapsedS:    Number.isFinite(e.elapsed_time) ? e.elapsed_time : null,
        distanceM:   Number.isFinite(e.segment?.distance) ? Math.round(e.segment.distance) : null,
        grade:       Number.isFinite(e.segment?.average_grade) ? e.segment.average_grade : null,
        komRank:     e.kom_rank >= 1 && e.kom_rank <= 10 ? e.kom_rank : null,
        prRank:      e.pr_rank >= 1 && e.pr_rank <= 3 ? e.pr_rank : null,
        localLegend: achievements.some(a => a.type === 'segment_effort_count_leader'),
      }
    })
    .filter(e => e.komRank || e.prRank || e.localLegend)
    .sort((a, b) => (a.komRank ?? 99) - (b.komRank ?? 99) || (a.prRank ?? 9) - (b.prRank ?? 9))
  return {
    efforts:          efforts.slice(0, MAX_EFFORTS),
    more:             Math.max(0, efforts.length - MAX_EFFORTS),
    segmentCount:     (detail?.segment_efforts ?? []).length,
    achievementCount: Number.isFinite(detail?.achievement_count) ? detail.achievement_count : null,
    prCount:          Number.isFinite(detail?.pr_count) ? detail.pr_count : null,
  }
}

// Strava calls a woman's best overall a QOM; ask who the rider is only when it matters.
const crownFor = athlete => athlete?.sex === 'F' ? 'QOM' : athlete?.sex === 'M' ? 'KOM' : null

const tooOld = (startTime, now) => !startTime || now - new Date(startTime).getTime() > RECENT_DAYS * DAY_MS

// A saved answer is final once it was fetched a day after the ride; before that, Strava may
// still be ranking the efforts, so it's checked again after an hour.
function isFresh(extras, startTime, now) {
  const fetched = extras?.fetchedAt ? new Date(extras.fetchedAt).getTime() : NaN
  if (!Number.isFinite(fetched)) return false
  const start = new Date(startTime).getTime()
  if (Number.isFinite(start) && fetched - start > SETTLE_MS) return true
  return now - fetched < RECHECK_MS
}

async function fetchExtras(stravaId, fetchJson, now) {
  const detail = await fetchJson(`/activities/${stravaId}`, { include_all_efforts: false })
  const extras = { ...notableEfforts(detail), crown: null, fetchedAt: new Date(now).toISOString() }
  if (extras.efforts.some(e => e.komRank === 1)) {
    extras.crown = crownFor(await fetchJson('/athlete').catch(() => null))
  }
  return extras
}

// GET /api/strava/segments/:id → { status, ...extras }
//   ok:      the notable efforts (maybe none), from the saved copy or Strava
//   old:     the ride is older than RECENT_DAYS; nothing asked
//   limited: Strava's rate limit; nothing saved yet (a saved copy is returned as ok instead)
//   gone:    Strava no longer has the ride
// Throws 'not found' (.status 404) for a ride that isn't one of the rider's Strava rides.
async function getSegments(stravaId, deps = {}) {
  const {
    db = getAdmin(),
    rider = await currentRider(),
    fetchJson = stravaFetch,
    now = Date.now(),
  } = deps
  if (!rider.connected) throw Object.assign(new Error('Not connected to Strava'), { status: 409 })

  let row = null
  if (db && rider.userId) {
    const { data, error } = await db.from('activities')
      .select('id, start_time, strava_extras')
      .eq('user_id', rider.userId).eq('source', 'strava').eq('external_id', stravaId)
      .maybeSingle()
    if (error) throw new Error('Could not read the ride')
    if (!data) throw Object.assign(new Error('Not one of your Strava rides'), { status: 404 })
    row = data
  }
  const saved = row ? row.strava_extras : memory.get(stravaId)
  const startTime = row?.start_time ?? null

  if (row && tooOld(startTime, now)) return saved ? { status: 'ok', ...saved } : { status: 'old', days: RECENT_DAYS }
  if (saved && isFresh(saved, startTime, now)) return { status: 'ok', ...saved }

  let extras
  try {
    extras = await fetchExtras(stravaId, fetchJson, now)
  } catch (e) {
    if (e.status === 429) return saved ? { status: 'ok', ...saved } : { status: 'limited' }
    if (e.status === 404) return { status: 'gone' }
    throw e
  }

  if (row) {
    const { error } = await db.from('activities').update({ strava_extras: extras })
      .eq('id', row.id).eq('user_id', rider.userId)
    if (error) throw new Error('Could not save the segments')
  } else {
    memory.set(stravaId, extras)
  }
  return { status: 'ok', ...extras }
}

module.exports = { getSegments, notableEfforts, isFresh, tooOld, crownFor, RECENT_DAYS }
