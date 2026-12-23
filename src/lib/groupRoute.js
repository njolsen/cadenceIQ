// A group ride's route and its scoring segments (CIQ-251). Pure: the screens and the tests use
// it. Routes come from a .gpx the organiser chooses or from one of their own rides; segments are
// CadenceIQ's own, marked by where they start and finish along the route. Never Strava's.
import { decodeRoute, encodeRoute } from './route.js'
import { circleShift, sharedRoute } from './rideShare.js'

export const GROUP_ROUTE = {
  MAX_POINTS: 1500,   // what's kept of a route
  STEP_M: 20,         // the closest two kept points are
  MIN_LENGTH_M: 1000,
  MAX_LENGTH_M: 400000,
  CLIMB_STEP_M: 3,    // a rise counts once the elevation has gone up this much
}

export const SEGMENT = {
  MIN_M: 200,
  MAX_M: 30000,
  PER_RIDE: 8,
  // Safety: nobody is timed down a hill. Refused when the average is below MIN_GRADE, or any
  // WINDOW_M of it drops steeper than MAX_DROP.
  MIN_GRADE: -2,
  WINDOW_M: 200,
  MAX_DROP: -6,
}

const M_PER_DEG = 111320
export function metres(a, b) {
  const k = Math.cos((a[0] * Math.PI) / 180)
  return Math.hypot((b[0] - a[0]) * M_PER_DEG, (b[1] - a[1]) * M_PER_DEG * k)
}

const distancesOf = points => points.reduce((out, p, i) => {
  out.push(i ? out[i - 1] + metres(points[i - 1], p) : 0)
  return out
}, [])

const between = (a, b, t) => a + (b - a) * t

// The value at `at` metres along the line.
function sample(dist, values, at) {
  let lo = 0, hi = dist.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (dist[mid] <= at) lo = mid
    else hi = mid
  }
  const t = dist[hi] > dist[lo] ? Math.max(0, Math.min(1, (at - dist[lo]) / (dist[hi] - dist[lo]))) : 0
  return between(values[lo], values[hi], t)
}

export function climbOf(elevations) {
  if (!elevations) return null
  let low = elevations[0], climb = 0
  for (const e of elevations) {
    if (e - low >= GROUP_ROUTE.CLIMB_STEP_M) { climb += e - low; low = e }
    else if (e < low) low = e
  }
  return Math.round(climb)
}

// [{ lat, lon, ele? }] → { line, elevations, lengthM, climbM }, or { error }.
// Elevation is kept only when every point has one.
export function routeFromPoints(raw) {
  const list = (raw ?? []).filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) &&
    Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)
  if (list.length < 2) return { error: 'There’s no route in that file.' }
  const points = list.map(p => [p.lat, p.lon])
  const dist = distancesOf(points)
  const length = dist[dist.length - 1]
  if (length < GROUP_ROUTE.MIN_LENGTH_M) return { error: 'That route is under 1 km.' }
  if (length > GROUP_ROUTE.MAX_LENGTH_M) return { error: 'That route is over 400 km.' }
  const hasEle = list.every(p => Number.isFinite(p.ele))
  const lats = points.map(p => p[0]), lons = points.map(p => p[1]), eles = hasEle ? list.map(p => p.ele) : null
  const count = Math.min(GROUP_ROUTE.MAX_POINTS, Math.max(2, Math.floor(length / GROUP_ROUTE.STEP_M) + 1))
  const kept = [], elevations = []
  for (let i = 0; i < count; i++) {
    const at = (length * i) / (count - 1)
    kept.push([sample(dist, lats, at), sample(dist, lons, at)])
    if (eles) elevations.push(Math.round(sample(dist, eles, at)))
  }
  const line = encodeRoute(kept)
  const rounded = distancesOf(decodeRoute(line))
  return {
    line,
    elevations: eles ? elevations : null,
    lengthM: Math.round(rounded[rounded.length - 1]),
    climbM: eles ? climbOf(elevations) : null,
  }
}

// The track or route points of a .gpx file's text.
export function gpxPoints(text) {
  const xml = String(text ?? '')
  const read = tag => [...xml.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'gi'))].map(m => ({
    lat: parseFloat(m[1].match(/\blat\s*=\s*["']([^"']+)/i)?.[1]),
    lon: parseFloat(m[1].match(/\blon\s*=\s*["']([^"']+)/i)?.[1]),
    ele: parseFloat(m[2]?.match(/<ele>([^<]+)</i)?.[1]),
  }))
  const track = read('trkpt')
  return track.length ? track : read('rtept')
}

// A route from one of the organiser's own rides. Everything near where the ride started and
// finished is cut first (the same hidden circles as the feed), and the longest piece left is
// the route, so a ride from home doesn't show home. rand: two numbers in [0, 1).
export function routeFromRide(ride, radiusM, rand = [Math.random(), Math.random()]) {
  const pieces = sharedRoute(ride.route, radiusM, circleShift(rand, radiusM)).map(decodeRoute)
  if (!pieces.length) return { error: 'Too little of that ride is left once its start and finish are hidden.' }
  const lengths = pieces.map(p => distancesOf(p).at(-1))
  const piece = pieces[lengths.indexOf(Math.max(...lengths))]
  const s = ride.series
  const known = s?.alt && s?.lat && s?.lon
    ? s.alt.map((alt, i) => ({ alt, at: [s.lat[i], s.lon[i]] })).filter(k => k.alt != null && k.at[0] != null && k.at[1] != null)
    : []
  // The recording's elevation at the nearest of its points.
  const ele = p => {
    let best = null, far = 250
    for (const k of known) {
      const d = metres(p, k.at)
      if (d < far) { far = d; best = k.alt }
    }
    return best
  }
  return routeFromPoints(piece.map(p => ({ lat: p[0], lon: p[1], ele: ele(p) })))
}

// A saved route ready to draw and measure: → { points, dist, elevations, length }
export function openRoute(route) {
  const points = decodeRoute(route?.line)
  const dist = distancesOf(points)
  const elevations = route?.elevations?.length === points.length ? route.elevations : null
  return { points, dist, elevations, length: dist.at(-1) ?? 0 }
}

// The distance along the route of the point nearest to [lat, lon].
export function alongRoute(open, p) {
  let best = 0, far = Infinity
  open.points.forEach((q, i) => {
    const d = metres(p, q)
    if (d < far) { far = d; best = open.dist[i] }
  })
  return best
}

// The part of the route between two distances: → { points, lengthM, grade, steepest }.
// grade and steepest (%) are null without elevation.
export function segmentOf(open, startM, endM) {
  const { points, dist, elevations, length } = open
  const from = Math.max(0, Math.min(startM, length)), to = Math.max(from, Math.min(endM, length))
  const lats = points.map(p => p[0]), lons = points.map(p => p[1])
  const at = d => [sample(dist, lats, d), sample(dist, lons, d)]
  const inner = points.filter((_, i) => dist[i] > from && dist[i] < to)
  const lengthM = Math.round(to - from)
  let grade = null, steepest = null
  if (elevations && lengthM > 0) {
    const ele = d => sample(dist, elevations, d)
    grade = Math.round(((ele(to) - ele(from)) / lengthM) * 10000) / 100
    const window = Math.min(SEGMENT.WINDOW_M, lengthM)
    steepest = Infinity
    for (let d = from; d <= to - window + 0.5; d += 20) steepest = Math.min(steepest, ((ele(d + window) - ele(d)) / window) * 100)
    if (!Number.isFinite(steepest)) steepest = grade
    steepest = Math.round(steepest * 10) / 10
  }
  return { points: [at(from), ...inner, at(to)], lengthM, grade, steepest }
}

export function segmentError({ name, startM, endM }, segment) {
  if (!name?.trim()) return 'Give the segment a name.'
  if (!(endM > startM)) return 'The finish has to be after the start.'
  if (segment.lengthM < SEGMENT.MIN_M) return `A segment is at least ${SEGMENT.MIN_M} m long.`
  if (segment.lengthM > SEGMENT.MAX_M) return `A segment is at most ${SEGMENT.MAX_M / 1000} km long.`
  if (segment.grade != null && (segment.grade < SEGMENT.MIN_GRADE || segment.steepest < SEGMENT.MAX_DROP)) {
    return 'That stretch goes downhill. Nobody is timed on a descent: choose a flat or climbing part.'
  }
  return null
}

// What's saved of a segment.
export function segmentRow(open, { name, startM, endM }) {
  const s = segmentOf(open, startM, endM)
  return {
    name: name.trim(), start_m: Math.round(startM), end_m: Math.round(endM), line: encodeRoute(s.points),
    grade: s.grade == null ? null : Math.min(40, s.grade),
  }
}

// ISO start times for the same ride on the following weeks, at the same local time.
export function weeklyStarts(startsAt, weeks) {
  return Array.from({ length: weeks }, (_, i) => {
    const d = new Date(startsAt)
    d.setDate(d.getDate() + 7 * (i + 1))
    return d.toISOString()
  })
}

// A route as a .gpx track, which Garmin Connect and the Wahoo app both import (CIQ-270).
export function routeGpx({ name, line, elevations }) {
  const points = decodeRoute(line)
  const ele = elevations?.length === points.length ? elevations : null
  const title = String(name).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
  const track = points.map(([lat, lon], i) =>
    `<trkpt lat="${lat.toFixed(5)}" lon="${lon.toFixed(5)}">${ele ? `<ele>${ele[i]}</ele>` : ''}</trkpt>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="CadenceIQ" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>${title}</name><trkseg>
${track}
</trkseg></trk>
</gpx>
`
}

export const gpxFileName = name => `${String(name).replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '-') || 'route'}.gpx`
