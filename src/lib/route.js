// A ride's route (CIQ-247): read from GPS positions, simplified and kept as an encoded polyline
// (Google's format, 5 decimals, about a metre) in `activities.route`. Pure: the app, the server
// readers (.fit, .gpx / .tcx, Garmin) and the tests use it. Indoor and virtual rides keep none:
// their positions are made-up places.

export const ROUTE = {
  MAX_POINTS: 500,   // what's kept of a route
  TOLERANCE_M: 8,    // a point closer than this to the line through its neighbours is dropped
  MIN_STEP_M: 5,     // points closer together than this are dropped first
  WORK_POINTS: 3000,  // a long recording is thinned to about this many before simplifying
  MIN_LENGTH_M: 200, // shorter than this isn't a route (GPS wandering on a trainer)
}

const M_PER_DEG = 111320
const RAD = Math.PI / 180

const valid = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
  Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && !(Math.abs(p[0]) < 0.001 && Math.abs(p[1]) < 0.001)

// Metres on a flat plane around the route's middle latitude: good enough at a ride's size.
function flat(points) {
  const k = Math.cos((points.reduce((s, p) => s + p[0], 0) / points.length) * RAD) * M_PER_DEG
  return points.map(([lat, lon]) => [lon * k, lat * M_PER_DEG])
}

function segmentDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

// Douglas-Peucker without recursion: the indexes to keep.
function simplify(xy, tolerance) {
  const keep = new Uint8Array(xy.length)
  keep[0] = keep[xy.length - 1] = 1
  const stack = [[0, xy.length - 1]]
  while (stack.length) {
    const [from, to] = stack.pop()
    let far = 0, at = 0
    for (let i = from + 1; i < to; i++) {
      const d = segmentDistance(xy[i], xy[from], xy[to])
      if (d > far) { far = d; at = i }
    }
    if (far > tolerance) {
      keep[at] = 1
      stack.push([from, at], [at, to])
    }
  }
  return keep
}

function encodeNumber(n) {
  let v = n < 0 ? ~(n << 1) : n << 1, out = ''
  while (v >= 0x20) {
    out += String.fromCharCode((0x20 | (v & 0x1f)) + 63)
    v >>= 5
  }
  return out + String.fromCharCode(v + 63)
}

// [[lat, lon], …] → encoded polyline
export function encodeRoute(points) {
  let lat = 0, lon = 0, out = ''
  for (const p of points) {
    const y = Math.round(p[0] * 1e5), x = Math.round(p[1] * 1e5)
    out += encodeNumber(y - lat) + encodeNumber(x - lon)
    lat = y
    lon = x
  }
  return out
}

// encoded polyline → [[lat, lon], …]; [] for anything unreadable
export function decodeRoute(text) {
  if (typeof text !== 'string' || !text) return []
  const points = []
  let i = 0, lat = 0, lon = 0
  const next = () => {
    let shift = 0, result = 0, b
    do {
      b = text.charCodeAt(i++) - 63
      if (!(b >= 0 && b < 64)) return null
      result |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (i < text.length) {
    const y = next(), x = y == null ? null : next()
    if (x == null) return []
    lat += y
    lon += x
    points.push([lat / 1e5, lon / 1e5])
  }
  return points
}

// Raw GPS positions → the route to keep, or null when there isn't one.
export function routeFrom(positions) {
  const points = (positions ?? []).filter(valid)
  if (points.length < 2) return null
  const all = flat(points)
  const thin = [0]
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const last = all[thin[thin.length - 1]]
    const step = Math.hypot(all[i][0] - last[0], all[i][1] - last[1])
    if (step >= ROUTE.MIN_STEP_M || i === points.length - 1) {
      thin.push(i)
      length += step
    }
  }
  if (length < ROUTE.MIN_LENGTH_M) return null
  const stride = Math.ceil(thin.length / ROUTE.WORK_POINTS)
  const work = stride > 1 ? thin.filter((_, i) => i % stride === 0 || i === thin.length - 1) : thin
  const xy = work.map(i => all[i])
  let tolerance = ROUTE.TOLERANCE_M, keep = simplify(xy, tolerance)
  while (keep.reduce((n, k) => n + k, 0) > ROUTE.MAX_POINTS) keep = simplify(xy, (tolerance *= 1.6))
  return encodeRoute(work.filter((_, i) => keep[i]).map(i => points[i]))
}

// Several pieces of one route (a shared route with its ends cut off, CIQ-125) in one box:
// → one SVG path, or null.
export function routeShapes(pieces, width, height, pad = 6) {
  const all = pieces.flat()
  const shape = routeShape(all, width, height, pad)
  if (!shape) return null
  const commands = shape.d.match(/[ML][^ML]+/g)
  let i = 0
  return pieces.map(p => p.map((_, j) => `${j ? 'L' : 'M'}${commands[i++].slice(1)}`).join('')).join('')
}

// The route's shape in a width × height box, north up, for drawing it without a map:
// → { d (SVG path), start: [x, y], end: [x, y] } or null.
export function routeShape(points, width, height, pad = 6) {
  if (!points || points.length < 2) return null
  const xy = flat(points)
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const scale = Math.min((width - pad * 2) / (maxX - minX || 1), (height - pad * 2) / (maxY - minY || 1))
  const left = (width - (maxX - minX) * scale) / 2, top = (height - (maxY - minY) * scale) / 2
  const at = ([x, y]) => [+(left + (x - minX) * scale).toFixed(1), +(top + (maxY - y) * scale).toFixed(1)]
  const drawn = xy.map(at)
  return {
    d: drawn.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(''),
    start: drawn[0],
    end: drawn[drawn.length - 1],
  }
}

// [[west, south], [east, north]] for the map to fit.
export function routeBounds(points) {
  const lats = points.map(p => p[0]), lons = points.map(p => p[1])
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]]
}
