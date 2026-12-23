// GPX and TCX ride files (CIQ-148): the XML formats Strava's and Garmin Connect's exports (and many
// devices) use next to .fit. Pure, no DOM, so the server reads them the same way it reads .fit
// (server/uploads.cjs) and the tests run in Node. Only what a ride needs is read: times, heart rate,
// cadence, power, distance, climbing and the route (lib/route.js, CIQ-247).
import { perSecond, bestEfforts } from './bestEfforts.js'
import { routeFrom } from './route.js'
import { seriesFrom } from './rideSeries.js'

export const TRACK = {
  MIN_SECONDS: 300, // under 5 minutes isn't a ride (as for .fit)
  PAUSE_S: 10,      // a longer gap between points is a stop: not moving time
  CLIMB_STEP_M: 2,  // climbing counts a rise once the elevation has gone up this much (GPS noise)
  MAX_POINTS: 200000,
}

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([^<]*)<`, 'i'))
  return m ? m[1].trim() : null
}
const num = s => {
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : null
}
const blocks = (xml, name) => {
  const re = new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>)`, 'gi')
  const out = []
  for (let m; (m = re.exec(xml)) && out.length < TRACK.MAX_POINTS;) out.push(m[0])
  return out
}

// 'gpx' | 'tcx' | null, from the start of the file's text.
export function trackKind(text) {
  const head = String(text ?? '').slice(0, 2000)
  if (/<gpx[\s>]/i.test(head)) return 'gpx'
  if (/<TrainingCenterDatabase[\s>]/i.test(head)) return 'tcx'
  return null
}

// A sport name from either file → the app's sport: cycling, running, or the name as written.
export function trackSport(name) {
  const s = String(name ?? '').toLowerCase()
  if (!s || /bik|cycl|ride|^1$/.test(s)) return 'cycling' // GPX without a type: a cycling app's upload
  if (/run|^9$/.test(s)) return 'running'
  return s.replace(/\s+/g, '_')
}

function haversine(a, b) {
  const R = 6371000, rad = d => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function gpxPoints(xml) {
  return blocks(xml, 'trkpt').map(p => {
    const attr = name => num(p.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1])
    return {
      t: Date.parse(tag(p, 'time')) / 1000,
      lat: attr('lat'), lon: attr('lon'), ele: num(tag(p, 'ele')),
      hr: num(tag(p, 'hr')), cad: num(tag(p, 'cad')), w: num(tag(p, 'power')) ?? num(tag(p, 'PowerInWatts')),
    }
  })
}

function tcxPoints(xml) {
  return blocks(xml, 'Trackpoint').map(p => ({
    t: Date.parse(tag(p, 'Time')) / 1000,
    lat: num(tag(p, 'LatitudeDegrees')), lon: num(tag(p, 'LongitudeDegrees')), ele: num(tag(p, 'AltitudeMeters')),
    dist: num(tag(p, 'DistanceMeters')),
    hr: num(tag((p.match(/<(?:\w+:)?HeartRateBpm\b[\s\S]*?<\/(?:\w+:)?HeartRateBpm>/i) ?? [''])[0], 'Value')),
    cad: num(tag(p, 'Cadence')), w: num(tag(p, 'Watts')),
  }))
}

// Normalized power from per-second watts: 30 s rolling average, then the 4th-power mean.
export function normalizedPower(watts) {
  if (!watts || watts.length < 30) return 0
  let sum = 0, sum4 = 0, n = 0
  for (let i = 0; i < watts.length; i++) {
    sum += watts[i] - (i >= 30 ? watts[i - 30] : 0)
    if (i >= 29) { sum4 += (sum / 30) ** 4; n++ }
  }
  return Math.round((sum4 / n) ** 0.25)
}

const avg = values => {
  const v = values.filter(x => x != null && x > 0)
  return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : 0
}

// Local 'YYYY-MM-DD' of an instant in the rider's timezone (GPX / TCX times are UTC).
export function localDate(ms, timezone) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
  } catch {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
  }
}

// Where the rider was, second by second, for timing a group ride's segments (CIQ-252).
// → [{ t (Unix s), lat, lon }], empty for a virtual ride (made-up places) or no file.
export function trackPositions(text) {
  const kind = trackKind(text)
  if (!kind || /virtual/i.test(String(text).match(kind === 'gpx' ? /<trk\b[\s\S]*?<trkseg/i : /<Activity\b[^>]*>/i)?.[0] ?? '')) return []
  return (kind === 'gpx' ? gpxPoints(String(text)) : tcxPoints(String(text)))
    .filter(p => Number.isFinite(p.t) && Number.isFinite(p.lat) && Number.isFinite(p.lon))
    .map(({ t, lat, lon }) => ({ t, lat, lon }))
    .sort((a, b) => a.t - b.t)
}

// The file's text → its summary, or null when it isn't a usable ride (no times, under 5 minutes).
// → { sport, virtual, start (ms), movingSeconds, distanceM, climbM, hr, maxHr, cadence, avgPower,
//     normalizedPower, efforts, route }
export function readTrack(text) {
  const kind = trackKind(text)
  if (!kind) return null
  const xml = String(text)
  const points = (kind === 'gpx' ? gpxPoints(xml) : tcxPoints(xml))
    .filter(p => Number.isFinite(p.t)).sort((a, b) => a.t - b.t)
  if (points.length < 2) return null

  let moving = 0, distance = 0, climb = 0, base = null
  const hasDist = points.some(p => p.dist != null)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], gap = b.t - a.t
    if (gap > 0 && gap <= TRACK.PAUSE_S) moving += gap
    if (!hasDist && a.lat != null && b.lat != null && a.lon != null && b.lon != null) distance += haversine(a, b)
  }
  if (hasDist) distance = points.reduce((m, p) => Math.max(m, p.dist ?? 0), 0)
  for (const p of points) {
    if (p.ele == null) continue
    if (base == null || p.ele < base) base = p.ele
    else if (p.ele - base >= TRACK.CLIMB_STEP_M) { climb += p.ele - base; base = p.ele }
  }
  moving = Math.round(moving)
  if (moving < TRACK.MIN_SECONDS) return null

  const sportName = kind === 'gpx' ? tag(xml.match(/<trk\b[\s\S]*?<trkseg/i)?.[0] ?? '', 'type')
    : xml.match(/<Activity\b[^>]*\bSport="([^"]+)"/i)?.[1]
  const virtualRide = /virtual/i.test(sportName ?? '')
  let covered = 0
  const series = seriesFrom(points.map((p, i) => {
    const a = points[i - 1]
    if (!hasDist && a && a.lat != null && p.lat != null && a.lon != null && p.lon != null) covered += haversine(a, p)
    return {
      t: p.t, dist: hasDist ? p.dist : covered, alt: p.ele, power: p.w, hr: p.hr, cad: p.cad,
      ...(virtualRide ? {} : { lat: p.lat, lon: p.lon }),
    }
  }))
  const watts = perSecond(points.filter(p => p.w != null).map(p => ({ t: p.t, w: p.w })))
  return {
    sport: trackSport(sportName),
    virtual: virtualRide,
    start: points[0].t * 1000,
    movingSeconds: moving,
    distanceM: Math.round(distance),
    climbM: Math.round(climb),
    hr: avg(points.map(p => p.hr)),
    maxHr: points.reduce((m, p) => Math.max(m, p.hr ?? 0), 0),
    cadence: avg(points.map(p => p.cad)),
    avgPower: watts.length ? Math.round(watts.reduce((s, w) => s + w, 0) / watts.length) : 0,
    normalizedPower: normalizedPower(watts),
    efforts: bestEfforts(watts),
    route: virtualRide ? null : routeFrom(points.map(p => [p.lat, p.lon])),
    series,
  }
}
