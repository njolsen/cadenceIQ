// Scoring a group ride (CIQ-252). Pure: the server times a rider's ride file with it and the
// screens work out the standings from the saved times, so nothing about the result is stored.
import { decodeRoute } from './route.js'

export const SCORE = {
  // Timing
  GATE_M: 35,          // how close to the start / finish line a ride has to cross
  NEAR_M: 60,          // and how close it has to stay to the segment in between
  CHECK_EVERY_M: 100,
  LENGTH_TOLERANCE: 0.2,
  MAX_GAP_S: 15,       // no crossing is read across a longer gap in the recording
  HEADING_M: 30,       // the stretch that gives a gate its direction
  MAX_SPEED_MS: 25,    // faster than this over a whole segment isn't a bike
  // Following the event's route (CIQ-330)
  ROUTE_SHARE: 0.8,    // this much of the route, in order, or the file isn't this ride
  LOOK_M: 500,         // how far ahead in the ride the next route point is looked for
  SAME_PASS: 0.02,     // two laps this close in how well they fit: the earlier one counts
  // The ride's window, around the event's start time
  EARLY_MIN: 15,
  LATE_H: 8,
  DEADLINE_H: 72,      // times can be added this long after the start, then results are final
  // Points
  SEGMENT_POINTS: [5, 3, 1],
  FINISH_BONUS: 1,     // timed on every segment that counts
  BEST_BONUS: 1,       // a segment ridden faster than the rider's own best on an earlier ride
  OVERALL_POINTS: [10, 6, 3],
  MIN_RIDERS: 2,       // scoreboard points need somebody to beat
}

export const scoringWindow = startsAt => {
  const start = new Date(startsAt).getTime()
  return { from: (start - SCORE.EARLY_MIN * 60000) / 1000, to: (start + SCORE.LATE_H * 3600000) / 1000 }
}
export const deadline = startsAt => new Date(new Date(startsAt).getTime() + SCORE.DEADLINE_H * 3600000)
export const isFinal = (startsAt, now = Date.now()) => now > deadline(startsAt).getTime()

// Flat x / y in metres around an origin: plenty over a segment's length.
function projector([lat0, lon0]) {
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180)
  return (lat, lon) => [(lon - lon0) * k, (lat - lat0) * 111320]
}

// A gate across the segment at `at`, facing from `behind` to `ahead`.
function gate(at, behind, ahead) {
  const dx = ahead[0] - behind[0], dy = ahead[1] - behind[1]
  const len = Math.hypot(dx, dy) || 1
  return { at, dir: [dx / len, dy / len] }
}

// The times the track goes through a gate, in the right direction.
function crossings(track, g) {
  const out = []
  const side = p => (p.x - g.at[0]) * g.dir[0] + (p.y - g.at[1]) * g.dir[1]
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1], b = track[i]
    if (b.t - a.t > SCORE.MAX_GAP_S || b.t <= a.t) continue
    const sa = side(a), sb = side(b)
    if (!(sa < 0 && sb >= 0)) continue
    const f = -sa / (sb - sa)
    const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f
    const off = Math.abs((x - g.at[0]) * -g.dir[1] + (y - g.at[1]) * g.dir[0])
    if (off <= SCORE.GATE_M) out.push({ i, t: a.t + (b.t - a.t) * f, x, y })
  }
  return out
}

function toLeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy
  const f = len ? Math.max(0, Math.min(1, ((p[0] - a.x) * dx + (p[1] - a.y) * dy) / len)) : 0
  return Math.hypot(p[0] - a.x - dx * f, p[1] - a.y - dy * f)
}

// Points every CHECK_EVERY_M along the segment (flat coordinates), and its end.
function checkpoints(line) {
  const out = []
  let next = SCORE.CHECK_EVERY_M, gone = 0
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i]
    const leg = Math.hypot(bx - ax, by - ay)
    while (leg && gone + leg >= next) {
      const f = (next - gone) / leg
      out.push([ax + (bx - ax) * f, ay + (by - ay) * f])
      next += SCORE.CHECK_EVERY_M
    }
    gone += leg
  }
  return { points: [...out, line[line.length - 1]], length: gone }
}

// Did the ride between these two crossings follow the segment, in order and about its length?
function follows(track, start, end, check) {
  const path = [start, ...track.slice(start.i, end.i), end]
  let ridden = 0
  for (let i = 1; i < path.length; i++) ridden += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)
  if (Math.abs(ridden - check.length) > check.length * SCORE.LENGTH_TOLERANCE) return false
  let leg = 1
  return check.points.every(p => {
    while (leg < path.length && toLeg(p, path[leg - 1], path[leg]) > SCORE.NEAR_M) leg++
    return leg < path.length
  })
}

const trackOf = (points, flat) => (points ?? [])
  .filter(p => Number.isFinite(p.t) && Number.isFinite(p.lat) && Number.isFinite(p.lon))
  .map(p => { const [x, y] = flat(p.lat, p.lon); return { t: p.t, x, y } })

// How many of the route's points (flat, in order) the track goes by, in order. A point not found
// is missed; the further the ride then goes without one, the further ahead the next is looked for,
// so a rider who cut a corner or joined late picks the route up again.
function followed(check, track) {
  let at = 0, hits = 0, misses = 0
  for (const p of check) {
    const reach = SCORE.LOOK_M + misses * SCORE.CHECK_EVERY_M * 1.5
    let gone = 0, found = false
    for (let i = at + 1; i < track.length && gone <= reach; i++) {
      if (toLeg(p, track[i - 1], track[i]) <= SCORE.NEAR_M) { at = i - 1; found = true; break }
      gone += Math.hypot(track[i].x - track[i - 1].x, track[i].y - track[i - 1].y)
    }
    if (found) { hits += 1; misses = 0 } else misses += 1
  }
  return hits
}

const flatLine = (line, flat) => decodeRoute(line).map(([lat, lon]) => flat(lat, lon))

// The share (0–1) of a route the ride followed, in order, inside the window.
export function routeShare(points, line, { from, to }) {
  const shape = decodeRoute(line)
  if (shape.length < 2) return 0
  const flat = projector(shape[0])
  const check = [flat(...shape[0]), ...checkpoints(flatLine(line, flat)).points]
  return followed(check, trackOf(points, flat).filter(p => p.t >= from && p.t <= to)) / check.length
}

// The route's points from `startM` back to its start, nearest first.
function before(line, flat, startM) {
  const path = flatLine(line, flat)
  const points = [path[0], ...checkpoints(path).points]
  return points.slice(0, Math.floor(startM / SCORE.CHECK_EVERY_M) + 1).reverse()
}

// The rider's time through a segment inside the window.
//   points: [{ t (Unix s), lat, lon }] in time order; line: the segment's encoded polyline
//   on: { route (encoded polyline), startM (where the segment starts on it) }. A lapped route
//   passes a segment more than once: the time taken is the pass whose ride up to it best matches
//   the route up to the segment. Without `on`, the first pass.
//   → { elapsedS (0.1 s), startedAt (Unix s) } or null
export function timeSegment(points, line, { from, to }, on = null) {
  const shape = decodeRoute(line)
  if (shape.length < 2) return null
  const flat = projector(shape[0])
  const seg = shape.map(([lat, lon]) => flat(lat, lon))
  const track = trackOf(points, flat)
  // The heading at each end, from the point HEADING_M in.
  const inward = (list, dist) => list.find((_, i) => i && dist(list[0], list[i]) >= SCORE.HEADING_M) ?? list[list.length - 1]
  const flatDist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const startGate = gate(seg[0], seg[0], inward(seg, flatDist))
  const reversed = [...seg].reverse()
  const endGate = gate(reversed[0], inward(reversed, flatDist), reversed[0])
  const check = checkpoints(seg)
  const starts = crossings(track, startGate).filter(c => c.t >= from && c.t <= to)
  if (!starts.length) return null
  const passes = []
  for (const end of crossings(track, endGate)) {
    // The latest start before this finish that rode the segment: waiting at the line doesn't count.
    for (let s = starts.length - 1; s >= 0; s--) {
      const start = starts[s]
      if (start.t >= end.t) continue
      if (passes.length && start.t <= passes[passes.length - 1].start.t) break
      if (check.length / (end.t - start.t) > SCORE.MAX_SPEED_MS) continue
      if (follows(track, start, end, check)) { passes.push({ start, end }); break }
    }
    if (passes.length && !on?.route) break
  }
  if (!passes.length) return null
  let pick = passes[0]
  if (on?.route && passes.length > 1) {
    const back = before(on.route, flat, on.startM ?? 0)
    const fits = passes.map(p => followed(back, [p.start, ...track.slice(0, p.start.i).filter(q => q.t >= from).reverse()]))
    const best = Math.max(...fits)
    pick = passes[fits.findIndex(f => f >= best - back.length * SCORE.SAME_PASS)]
  }
  return { elapsedS: Math.round((pick.end.t - pick.start.t) * 10) / 10, startedAt: pick.start.t }
}

// Places for an already sorted list: equal entries share one and the next is skipped.
function placed(sorted, same) {
  let place = 0
  return sorted.map((row, i) => {
    if (!i || !same(sorted[i - 1], row)) place = i + 1
    return { ...row, place }
  })
}

export const timeKey = (...ids) => ids.join(':')

// Each rider's fastest time on each segment before a ride: what they have to beat for the bonus.
//   history: [{ eventId, segmentId, userId, elapsedS, startedAt }]; removed: Set of
//   timeKey(eventId, segmentId, userId) → Map of timeKey(segmentId, userId) → seconds
export function previousBests(history, startsAt, removed = new Set()) {
  const { from } = scoringWindow(startsAt)
  const bests = new Map()
  for (const t of history) {
    if (!(new Date(t.startedAt).getTime() / 1000 < from) || removed.has(timeKey(t.eventId, t.segmentId, t.userId))) continue
    const key = timeKey(t.segmentId, t.userId)
    if (!(t.elapsedS >= bests.get(key))) bests.set(key, t.elapsedS)
  }
  return bests
}

// The standings of a ride.
//   segments: [{ id }] the scoring ones; times: [{ segmentId, userId, elapsedS }]; voided: ids;
//   removed: Set of timeKey(segmentId, userId) the organiser took out; bests: previousBests()
//   → { segments: [{ id, voided, ranking: [{ userId, elapsedS, place, points, best }], removed: [{ userId, elapsedS }] }],
//       standings: [{ userId, points, finishBonus, bestBonus, wins, seconds, timed, place, scoreboard }] }
export function scoreRide({ segments, times, voided = [], removed = new Set(), bests = new Map() }) {
  const riders = new Map()
  const rider = userId => {
    if (!riders.has(userId)) riders.set(userId, { userId, points: 0, finishBonus: 0, bestBonus: 0, wins: 0, seconds: 0, timed: 0 })
    return riders.get(userId)
  }
  const results = segments.map(segment => {
    const out = voided.includes(segment.id)
    const all = times.filter(t => t.segmentId === segment.id).sort((a, b) => a.elapsedS - b.elapsedS)
    const struck = t => removed.has(timeKey(segment.id, t.userId))
    const sorted = all.filter(t => !struck(t))
    const ranking = placed(sorted, (a, b) => a.elapsedS === b.elapsedS).map(t => ({
      userId: t.userId, elapsedS: t.elapsedS, place: t.place,
      points: out ? 0 : SCORE.SEGMENT_POINTS[t.place - 1] ?? 0,
      best: !out && t.elapsedS < bests.get(timeKey(segment.id, t.userId)),
    }))
    for (const t of ranking) {
      const r = rider(t.userId)
      if (out) continue
      r.timed += 1
      r.points += t.points
      if (t.best) { r.points += SCORE.BEST_BONUS; r.bestBonus += SCORE.BEST_BONUS }
      if (t.place === 1) r.wins += 1
      if (t.place === 2) r.seconds += 1
    }
    return { id: segment.id, voided: out, ranking, removed: all.filter(struck).map(t => ({ userId: t.userId, elapsedS: t.elapsedS })) }
  })
  const counted = results.filter(r => !r.voided).length
  for (const r of riders.values()) {
    if (!counted || r.timed !== counted) continue
    r.finishBonus = SCORE.FINISH_BONUS
    r.points += SCORE.FINISH_BONUS
  }
  const level = (a, b) => a.points === b.points && a.wins === b.wins && a.seconds === b.seconds
  const sorted = [...riders.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.seconds - a.seconds)
  const enough = sorted.filter(r => r.timed > 0).length >= SCORE.MIN_RIDERS
  return {
    segments: results,
    standings: placed(sorted, level).map(r => ({
      ...r, scoreboard: enough && r.points > 0 ? SCORE.OVERALL_POINTS[r.place - 1] ?? 0 : 0,
    })),
  }
}

// 4:07.3, 1:02:09
export function timeText(seconds) {
  const tenths = Math.round(seconds * 10)
  const h = Math.floor(tenths / 36000), m = Math.floor((tenths % 36000) / 600), s = (tenths % 600) / 10
  const pad = n => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(Math.floor(s))}` : `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`
}
