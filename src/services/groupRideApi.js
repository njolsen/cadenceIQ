import { gzipSync } from 'fflate'
import { supabase } from './supabase'
import { apiFetch } from './apiFetch'
import { loadEvents } from './socialApi'
import { weeklyStarts } from '../lib/groupRoute'
import { timeKey } from '../lib/groupScore'

// A registered group ride (CIQ-251): a group event with a route and the segments that score.
// Row-level security decides who reads and writes (migration 20261224140000_group_rides.sql).

const ROUTE_COLUMNS = 'id, group_id, user_id, name, line, elevations, length_m, climb_m, created_at, ' +
  'group_segments(id, route_id, user_id, name, start_m, end_m, line, grade)'
const RIDE_SOURCES = ['cadenceiq', 'zwift', 'upload', 'manual'] // never Strava's or Garmin's

function fail(message, error) {
  const err = new Error(message)
  err.cause = error
  return err
}

const routeFromRow = r => ({
  id: r.id, groupId: r.group_id, userId: r.user_id, name: r.name, line: r.line, elevations: r.elevations,
  lengthM: r.length_m, climbM: r.climb_m,
  segments: (r.group_segments ?? [])
    .map(s => ({
      id: s.id, userId: s.user_id, name: s.name, startM: s.start_m, endM: s.end_m, line: s.line,
      grade: s.grade == null ? null : Number(s.grade),
    }))
    .sort((a, b) => a.startM - b.startM),
})

// The group's saved routes, newest first, each with its segments.
export async function loadRoutes(groupId) {
  const { data, error } = await supabase.from('group_routes').select(ROUTE_COLUMNS)
    .eq('group_id', groupId).order('created_at', { ascending: false }).limit(50)
  if (error) throw fail('Couldn’t load the group’s routes', error)
  return data.map(routeFromRow)
}

// The routes of the events among these that have one: { eventId: encoded line } (CIQ-269).
export async function loadEventRoutes(eventIds) {
  if (!eventIds.length) return {}
  const { data, error } = await supabase.from('group_events').select('id, group_routes(line)')
    .in('id', eventIds).not('route_id', 'is', null)
  if (error) throw fail('Couldn’t load the events’ routes', error)
  return Object.fromEntries((data ?? []).filter(e => e.group_routes?.line).map(e => [e.id, e.group_routes.line]))
}

export async function loadRouteLine(routeId) {
  const { data, error } = await supabase.from('group_routes').select('line').eq('id', routeId).maybeSingle()
  if (error) throw fail('Couldn’t load the route', error)
  return data?.line ?? null
}

// route: from routeFromPoints() / routeFromRide()
export async function saveRoute(groupId, name, route) {
  const { data, error } = await supabase.from('group_routes').insert({
    group_id: groupId, name: name.trim().slice(0, 80), line: route.line, elevations: route.elevations,
    length_m: route.lengthM, climb_m: route.climbM,
  }).select('id').single()
  if (error) throw fail('Couldn’t save the route', error)
  return data.id
}

// Give the ride a route (or none). The old route's scoring picks go with it.
export async function setEventRoute(eventId, routeId) {
  const dropped = await supabase.from('group_event_segments').delete().eq('event_id', eventId)
  if (dropped.error) throw fail('Couldn’t change the route', dropped.error)
  const { error } = await supabase.from('group_events').update({ route_id: routeId }).eq('id', eventId)
  if (error) throw fail('Couldn’t change the route', error)
}

export async function removeRoute(routeId) {
  const { error } = await supabase.from('group_routes').delete().eq('id', routeId)
  if (error) throw fail('Couldn’t delete the route', error)
}

// row: from segmentRow()
export async function addSegment(route, row) {
  const { data, error } = await supabase.from('group_segments')
    .insert({ ...row, route_id: route.id, group_id: route.groupId }).select('id').single()
  if (error) throw fail('Couldn’t save the segment', error)
  return data.id
}

export async function removeSegment(segmentId) {
  const { error } = await supabase.from('group_segments').delete().eq('id', segmentId)
  if (error) throw fail('Couldn’t delete the segment', error)
}

export async function setScoring(event, segmentId, on) {
  const { error } = on
    ? await supabase.from('group_event_segments').insert({ event_id: event.id, segment_id: segmentId, group_id: event.groupId })
    : await supabase.from('group_event_segments').delete().eq('event_id', event.id).eq('segment_id', segmentId)
  if (error) throw fail('Couldn’t save the scoring segments', error)
}

// The same ride on each of the next `weeks` weeks, with its route and scoring segments.
export async function repeatWeekly(event, weeks) {
  const starts = weeklyStarts(event.startsAt, weeks)
  const { data, error } = await supabase.from('group_events').insert(starts.map(startsAt => ({
    group_id: event.groupId, title: event.title, kind: event.kind, starts_at: startsAt,
    location: event.location || null, details: event.details || null, url: event.url || null,
  }))).select('id')
  if (error) throw fail('Couldn’t post the weekly rides', error)
  const ids = data.map(d => d.id)
  if (!event.routeId) return
  // The insert grant covers the whole row, but the route is set here so both ways go the same.
  const routed = await supabase.from('group_events').update({ route_id: event.routeId }).in('id', ids)
  if (routed.error) throw fail('Posted the rides, but not their route', routed.error)
  if (!event.segmentIds.length) return
  const picked = await supabase.from('group_event_segments').insert(ids.flatMap(id =>
    event.segmentIds.map(segmentId => ({ event_id: id, segment_id: segmentId, group_id: event.groupId }))))
  if (picked.error) throw fail('Posted the rides, but not their segments', picked.error)
}

// My own outdoor rides with a route, newest first, to take a route from.
export async function loadMyRoutedRides(userId) {
  const { data, error } = await supabase.from('activities').select('id, name, date, distance_m')
    .eq('user_id', userId).in('source', RIDE_SOURCES).not('route', 'is', null)
    .order('date', { ascending: false }).limit(30)
  if (error) throw fail('Couldn’t load your rides', error)
  return data.map(r => ({ id: r.id, name: r.name || 'Ride', date: r.date, distanceM: r.distance_m }))
}

// One of those rides' route and recording, and the radius the rider hides around home.
export async function loadRideRoute(userId, rideId) {
  const [ride, sharing] = await Promise.all([
    supabase.from('activities').select('route, series').eq('id', rideId).single(),
    supabase.from('ride_sharing').select('privacy_m').eq('user_id', userId).maybeSingle(),
  ])
  if (ride.error || sharing.error) throw fail('Couldn’t load that ride', ride.error ?? sharing.error)
  return { route: ride.data.route, series: ride.data.series, radiusM: sharing.data?.privacy_m ?? 500 }
}

// Group rides with scoring segments that started in the last `days`, newest first (CIQ-252).
export async function loadRecentRides({ groupId, days = 30, before = new Date().toISOString() } = {}) {
  const events = await loadEvents({ since: new Date(Date.now() - days * 86400000).toISOString(), groupId })
  return events.filter(e => e.kind === 'ride' && e.segmentIds.length && e.startsAt < before).reverse()
}

const PAGE = 1000

// Every row of a query, a page at a time.
export async function allRows(query, message) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1)
    if (error) throw fail(message, error)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

export const timeFromRow = t => ({
  eventId: t.event_id, segmentId: t.segment_id, userId: t.user_id, elapsedS: Number(t.elapsed_s), startedAt: t.started_at,
})

// A ride's segment times, plus those on the same segments from other rides (for personal bests)
// and the ones the organiser took out (CIQ-262). segmentIds: the ride's scoring segments.
//   → { times, history, removed: Set of timeKey(eventId, segmentId, userId) }
export async function loadRideTimes(eventId, segmentIds) {
  const message = 'Couldn’t load the times'
  const [history, removed] = await Promise.all([
    allRows(() => supabase.from('group_ride_times').select('event_id, segment_id, user_id, elapsed_s, started_at')
      .in('segment_id', segmentIds).order('event_id').order('segment_id').order('user_id'), message),
    allRows(() => supabase.from('group_ride_removed_times').select('event_id, segment_id, user_id')
      .order('event_id').order('segment_id').order('user_id'), message),
  ])
  const rows = history.map(timeFromRow)
  return {
    times: rows.filter(t => t.eventId === eventId),
    history: rows,
    removed: new Set(removed.map(r => timeKey(r.event_id, r.segment_id, r.user_id))),
  }
}

// The organiser takes one rider's time out of a ride's results, or puts it back.
export async function setTimeRemoved(event, segmentId, userId, removed) {
  const { error } = removed
    ? await supabase.from('group_ride_removed_times')
      .insert({ event_id: event.id, segment_id: segmentId, group_id: event.groupId, user_id: userId })
    : await supabase.from('group_ride_removed_times').delete()
      .eq('event_id', event.id).eq('segment_id', segmentId).eq('user_id', userId)
  if (error) throw fail('Couldn’t change that time', error)
}

// The rider's own ride file, read by the server for their segment times. → { timed, of }
export async function addRideFile(eventId, file) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const body = /\.gz$/i.test(file.name) ? bytes : gzipSync(bytes)
  const r = await apiFetch(`/api/group-rides/${eventId}/times`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || 'Couldn’t send that file')
  return data
}

export async function removeMyTimes(eventId, userId) {
  const { error } = await supabase.from('group_ride_times').delete().eq('event_id', eventId).eq('user_id', userId)
  if (error) throw fail('Couldn’t remove your times', error)
}

export async function setVoided(eventId, segmentId, voided) {
  const { error } = await supabase.from('group_event_segments').update({ voided })
    .eq('event_id', eventId).eq('segment_id', segmentId)
  if (error) throw fail('Couldn’t change that segment', error)
}
