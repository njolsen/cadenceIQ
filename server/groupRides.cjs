'use strict'

// Scoring a group ride (CIQ-252). A rider adds their own ride file; this times them on the
// ride's scoring segments from its GPS (src/lib/groupScore.js) and keeps the times only, never
// the file or where else they went. Only this writes `group_ride_times` (the service key).
//
//   POST /api/group-rides/:eventId/times   raw .fit / .gpx / .tcx, gzipped or not
//     → { timed, of }

const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { openBody } = require('./uploads.cjs')
const { isFitFile, fitPositions } = require('./fit.cjs')
const { loadTracks } = require('./utils.cjs')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let scoreModule
const loadScore = () => (scoreModule ??= import('../src/lib/groupScore.js'))

const refuse = (status, message) => Object.assign(new Error(message), { status })
const ok = ({ data, error }) => {
  if (error) throw Object.assign(new Error('database'), { cause: error })
  return data
}

async function positionsOf(body) {
  let buf
  try { buf = openBody(body) } catch (err) { throw refuse(400, err.message) }
  if (isFitFile(buf)) return fitPositions(buf)
  const { trackPositions } = await loadTracks()
  return trackPositions(Buffer.isBuffer(buf) ? buf.toString('utf8') : '')
}

const blocked = async (db, a, b) =>
  Boolean(ok(await db.from('rider_blocks').select('user_id').eq('user_id', a).eq('blocked_id', b).maybeSingle()))

// Who may add a ride file: whoever can see the event. An event with a start point is open to any
// rider the poster hasn't blocked, and who hasn't blocked them (CIQ-330). Without one it's the
// poster and their followers (CIQ-317), or for an event posted in a group, its members.
async function canRide(db, userId, event) {
  if (event.user_id === userId) return true
  if (event.start_lat != null) {
    return !await blocked(db, userId, event.user_id) && !await blocked(db, event.user_id, userId)
  }
  if (event.group_id) {
    return Boolean(ok(await db.from('group_members').select('user_id').eq('group_id', event.group_id).eq('user_id', userId).maybeSingle()))
  }
  return Boolean(ok(await db.from('follows').select('follower_id')
    .eq('follower_id', userId).eq('followee_id', event.user_id).eq('status', 'accepted').maybeSingle()))
}

async function addTimes(db, userId, eventId, body, now = Date.now()) {
  const gone = () => refuse(404, 'That ride isn’t there any more.')
  if (!UUID.test(eventId)) throw gone()
  const event = ok(await db.from('group_events')
    .select('id, user_id, group_id, kind, starts_at, start_lat, route_id, group_event_segments(segment_id, group_segments(line, start_m))')
    .eq('id', eventId).maybeSingle())
  if (!event || event.kind !== 'ride') throw gone()
  if (!await canRide(db, userId, event)) throw gone()
  const picked = event.group_event_segments ?? []
  if (!picked.length) throw refuse(400, 'This ride has no scoring segments.')
  const { timeSegment, routeShare, scoringWindow, isFinal, SCORE } = await loadScore()
  if (now < scoringWindow(event.starts_at).from * 1000) throw refuse(400, 'This ride hasn’t started yet.')
  if (isFinal(event.starts_at, now)) throw refuse(409, 'The results are final: the deadline for adding rides has passed.')

  const points = await positionsOf(body)
  if (points.length < 2) throw refuse(400, 'There’s no GPS track in that file. Use the .fit, .gpx or .tcx file of your outdoor ride.')
  const window = scoringWindow(event.starts_at)
  const route = event.route_id
    ? ok(await db.from('group_routes').select('line').eq('id', event.route_id).maybeSingle())?.line
    : null
  if (route) {
    const share = routeShare(points, route, window)
    if (share < SCORE.ROUTE_SHARE) {
      throw refuse(422, `That ride followed ${Math.round(share * 100)}% of this event’s route. It takes ${SCORE.ROUTE_SHARE * 100}% to count.`)
    }
  }
  const times = picked.flatMap(p => {
    const t = timeSegment(points, p.group_segments?.line, window, { route, startM: p.group_segments?.start_m })
    return t ? [{ segmentId: p.segment_id, elapsedS: t.elapsedS, startedAt: new Date(t.startedAt * 1000).toISOString() }] : []
  })
  if (!times.length) throw refuse(422, 'That file doesn’t go through any scoring segment at the time of this ride.')

  // The same file under two names isn't two riders.
  const others = ok(await db.from('group_ride_times').select('segment_id, user_id, elapsed_s, started_at').eq('event_id', eventId).neq('user_id', userId))
  const copied = times.every(t => others.some(o => o.segment_id === t.segmentId &&
    Number(o.elapsed_s) === t.elapsedS && Date.parse(o.started_at) === Date.parse(t.startedAt)))
  if (copied) throw refuse(409, 'Another rider already added that same ride file. Use your own.')

  // A new file replaces what the rider had.
  ok(await db.from('group_ride_times').delete().eq('event_id', eventId).eq('user_id', userId))
  ok(await db.from('group_ride_times').insert(times.map(t => ({
    event_id: eventId, segment_id: t.segmentId, group_id: event.group_id, user_id: userId,
    elapsed_s: t.elapsedS, started_at: t.startedAt,
  }))))
  // Riding it is joining it.
  ok(await db.from('group_event_rsvps').upsert({ event_id: eventId, user_id: userId, status: 'going' }, { onConflict: 'event_id,user_id' }))
  return { timed: times.length, of: picked.length }
}

function groupRidesRouter(deps = {}) {
  const router = express.Router()
  router.post('/:eventId/times', express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
    const db = (deps.getAdmin ?? getAdmin)()
    if (!db) return res.status(503).json({ error: 'Group rides need the hosted database.' })
    if (!req.userId) return res.status(401).json({ error: 'Sign in to CadenceIQ first' })
    try {
      res.json(await addTimes(db, req.userId, req.params.eventId, req.body))
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message })
      console.error('[GroupRides] could not time a ride:', err.cause?.code ?? err.message)
      res.status(500).json({ error: 'Couldn’t time that ride. Try again.' })
    }
  })
  return router
}

module.exports = { groupRidesRouter, addTimes }
