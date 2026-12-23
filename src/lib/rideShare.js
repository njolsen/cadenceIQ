import { decodeRoute, encodeRoute } from './route.js'

// What others see of a shared ride (CIQ-125). Pure, and used by the server (server/feed.cjs):
// the full route never leaves it.

export const SHARE = {
  RADII: [200, 500, 1000], // metres hidden around the start and the finish
  DEFAULT_RADIUS: 500,
  STEP_M: 20,              // the line is checked this often, so a long straight can't cross a circle
  MIN_LENGTH_M: 200,       // less than this left over isn't worth showing
}

const M_PER_DEG = 111320

function metres(a, b) {
  const k = Math.cos((a[0] * Math.PI) / 180)
  return Math.hypot((b[0] - a[0]) * M_PER_DEG, (b[1] - a[1]) * M_PER_DEG * k)
}

const moved = ([lat, lon], [east, north]) =>
  [lat + north / M_PER_DEG, lon + east / (M_PER_DEG * Math.cos((lat * Math.PI) / 180))]

// Where the hidden circle sits, from two numbers in [0, 1) that are stable for the rider:
// off the true start by 20–60% of the radius, so its edge doesn't point at home.
export function circleShift([turn, far], radiusM) {
  const d = radiusM * (0.2 + 0.4 * far)
  return [d * Math.cos(2 * Math.PI * turn), d * Math.sin(2 * Math.PI * turn)]
}

// The route with everything near its start and finish cut out, as encoded pieces (none when too
// little is left). The circle grows by the shift, so nothing within radiusM of either end shows,
// even where the ride passes back through.
function outsideCircles(start, end, radiusM, shift) {
  const radius = radiusM + Math.hypot(...shift)
  const centres = [moved(start, shift), moved(end, shift)]
  return p => centres.every(c => metres(c, p) > radius)
}

export function sharedRoute(encoded, radiusM, shift = [0, 0]) {
  const points = decodeRoute(encoded)
  if (points.length < 2) return []
  const outside = outsideCircles(points[0], points[points.length - 1], radiusM, shift)

  const pieces = []
  let piece = [], length = 0, last = null
  const close = () => {
    if (piece.length > 1) pieces.push(piece)
    piece = []
  }
  // Walk the line in short steps; keep the ride's own points, plus where a piece starts and ends.
  const visit = (p, own) => {
    if (!outside(p)) {
      if (piece.length && last && piece[piece.length - 1] !== last) piece.push(last)
      close()
      last = null
      return
    }
    if (last) length += metres(last, p)
    if (!piece.length || own) piece.push(p)
    last = p
  }
  visit(points[0], true)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const steps = Math.max(1, Math.ceil(metres(a, b) / SHARE.STEP_M))
    for (let s = 1; s <= steps; s++) {
      visit(s === steps ? b : [a[0] + (b[0] - a[0]) * (s / steps), a[1] + (b[1] - a[1]) * (s / steps)], s === steps)
    }
  }
  if (piece.length && last && piece[piece.length - 1] !== last) piece.push(last)
  close()
  return length >= SHARE.MIN_LENGTH_M ? pieces.map(encodeRoute) : []
}

const num = v => (v == null ? null : Number(v))

const radiusOf = row => (SHARE.RADII.includes(row.privacy_m) ? row.privacy_m : SHARE.DEFAULT_RADIUS)

// The ride's chart series (lib/rideSeries.js) as others may see it (CIQ-248). Power, cadence and
// heart rate only when shared. With the map shared, every point near the start or the finish is
// left out (the same hidden circles as the line), and time and distance count from the first
// point left; without it, no positions at all. routeShown: the card has a line to show.
export function sharedSeries(series, row, { seed, routeShown }) {
  if (!series || !row.has_settings) return null
  const out = { ...series }
  if (!row.show_power) { delete out.power; delete out.cad }
  if (!row.show_hr) delete out.hr
  const { lat, lon } = series
  if (!routeShown || !lat || !lon) {
    delete out.lat
    delete out.lon
    return out
  }
  const has = i => lat[i] != null && lon[i] != null
  const placed = series.t.map((_, i) => i).filter(has)
  if (!placed.length) { delete out.lat; delete out.lon; return out }
  const ends = row.route ? decodeRoute(row.route) : placed.map(i => [lat[i], lon[i]])
  const radius = radiusOf(row)
  const outside = outsideCircles(ends[0], ends[ends.length - 1], radius, circleShift(seed, radius))
  const ok = series.t.map((_, i) => (has(i) ? outside([lat[i], lon[i]]) : null))
  // A point with no position shows only between two that may.
  const before = [], after = []
  for (let i = 0, last = false; i < ok.length; i++) before[i] = last = ok[i] ?? last
  for (let i = ok.length - 1, next = false; i >= 0; i--) after[i] = next = ok[i] ?? next
  const keep = series.t.map((_, i) => i).filter(i => ok[i] ?? (before[i] && after[i]))
  if (keep.length < 2) return null
  for (const [k, values] of Object.entries(out)) if (Array.isArray(values)) out[k] = keep.map(i => values[i])
  for (const k of ['t', 'dist']) {
    if (!out[k]) continue
    const base = out[k].find(v => v != null)
    out[k] = out[k].map(v => (v == null ? null : v - base))
  }
  return out
}

// A row from ride_feed() → the card others may see. The owner gets the same, so they see exactly
// what they share. Title and route need the rider's Ride sharing choices to have been saved; power
// (and TSS and the workout's shape) and heart rate only when turned on. A ride of the viewer's own
// that nobody else sees (row.shared false) is shown to them whole. seed: the circle's shift;
// segments(blocks): the planned workout's shape.
export function rideCard(row, { seed, segments }) {
  const onlyMe = Boolean(row.mine) && row.shared === false
  const chosen = onlyMe || Boolean(row.has_settings)
  const radius = radiusOf(row)
  const power = onlyMe || (chosen && row.show_power)
  const shape = power && row.indoor && Array.isArray(row.workout) ? segments(row.workout) : []
  return {
    id: row.id, userId: row.user_id,
    firstName: row.first_name ?? '', lastInitial: row.last_initial ?? '', avatarUrl: row.avatar_url ?? null,
    mine: row.mine, hidden: row.hidden, groups: row.group_names ?? [], friend: row.friend,
    shared: !onlyMe, device: row.device ?? null, stravaId: row.mine ? (row.strava_id ?? null) : null,
    at: row.at, source: row.source, title: chosen ? (row.name ?? '') : '', indoor: row.indoor,
    movingS: num(row.moving_s), distanceM: num(row.distance_m), climbM: num(row.climb_m),
    avgPower: power ? num(row.avg_power) : null,
    tss: power ? num(row.tss) : null,
    avgHr: onlyMe || (chosen && row.show_hr) ? num(row.avg_hr) : null,
    shape,
    route: onlyMe ? (row.route && !row.indoor ? [row.route] : [])
      : chosen && row.show_route && !row.indoor && row.route ? sharedRoute(row.route, radius, circleShift(seed, radius)) : [],
    kudos: Number(row.kudos ?? 0), kudoed: Boolean(row.kudoed), comments: Number(row.comments ?? 0),
  }
}
