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
export function sharedRoute(encoded, radiusM, shift = [0, 0]) {
  const points = decodeRoute(encoded)
  if (points.length < 2) return []
  const radius = radiusM + Math.hypot(...shift)
  const centres = [moved(points[0], shift), moved(points[points.length - 1], shift)]
  const outside = p => centres.every(c => metres(c, p) > radius)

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

// A row from ride_feed() → the card others may see. The owner gets the same, so they see exactly
// what they share. Title and route need the rider's Ride sharing choices to have been saved; power
// (and TSS and the workout's shape) and heart rate only when turned on. seed: the circle's shift;
// segments(blocks): the planned workout's shape.
export function rideCard(row, { seed, segments }) {
  const chosen = Boolean(row.has_settings)
  const radius = SHARE.RADII.includes(row.privacy_m) ? row.privacy_m : SHARE.DEFAULT_RADIUS
  const power = chosen && row.show_power
  const shape = power && row.indoor && Array.isArray(row.workout) ? segments(row.workout) : []
  return {
    id: row.id, userId: row.user_id,
    firstName: row.first_name ?? '', lastInitial: row.last_initial ?? '', avatarUrl: row.avatar_url ?? null,
    mine: row.mine, hidden: row.hidden, groups: row.group_names ?? [], friend: row.friend,
    at: row.at, source: row.source, title: chosen ? (row.name ?? '') : '', indoor: row.indoor,
    movingS: num(row.moving_s), distanceM: num(row.distance_m), climbM: num(row.climb_m),
    avgPower: power ? num(row.avg_power) : null,
    tss: power ? num(row.tss) : null,
    avgHr: chosen && row.show_hr ? num(row.avg_hr) : null,
    shape,
    route: chosen && row.show_route && !row.indoor && row.route ? sharedRoute(row.route, radius, circleShift(seed, radius)) : [],
    kudos: Number(row.kudos ?? 0), kudoed: Boolean(row.kudoed), comments: Number(row.comments ?? 0),
  }
}
