// The Terrain view (CIQ-229): the workout as hills, the harder the step the higher the ground.
// Pure: seconds along, height 0–1 up.
export const TERRAIN = {
  EVERY_S: 4,       // a point on the ground every 4 seconds
  SLOPE_S: 24,      // the climb from one step's height to the next takes this long (less in a short step)
  LOW: 0.35,        // share of FTP drawn as the valley floor…
  HIGH: 1.35,       // …and as the summit
  SMOOTH_S: 30,     // a free ride's ground is its own power over the last 30 s
  GHOST_KJ: 25,     // the plan's ghost is at the edge of its range at this gap
}

const clamp01 = n => Math.min(1, Math.max(0, n))
export const heightOf = v => clamp01((v - TERRAIN.LOW) / (TERRAIN.HIGH - TERRAIN.LOW))
const ease = x => x * x * (3 - 2 * x)

// The ground's height t seconds into a workout of laid-out steps.
export function groundAt(steps, t) {
  if (!steps.length) return 0
  const at = Math.min(steps.at(-1).end, Math.max(0, t))
  const i = Math.max(0, steps.findIndex(s => at < s.end || s === steps.at(-1)))
  const s = steps[i]
  const before = steps[i - 1], after = steps[i + 1]
  const here = heightOf(s.v)
  const half = other => Math.min(TERRAIN.SLOPE_S, s.dur, other.dur) / 2
  if (before && at - s.start < half(before)) {
    const w = half(before)
    return heightOf(before.v) + (here - heightOf(before.v)) * ease(0.5 + (at - s.start) / (2 * w))
  }
  if (after && s.end - at < half(after)) {
    const w = half(after)
    return here + (heightOf(after.v) - here) * ease(0.5 - (s.end - at) / (2 * w))
  }
  return here
}

// Points [t, height] from one moment to another, both ends included.
export function groundPoints(heightAt, from, to) {
  const out = []
  for (let t = from; t < to; t += TERRAIN.EVERY_S) out.push([t, heightAt(t)])
  out.push([to, heightAt(to)])
  return out
}

// A free ride's ground: each second's height from the average power of the seconds before it.
// base = the watts drawn as 100% (the rider's FTP, or a stand-in without one).
export function riddenGround(trace, base) {
  const out = []
  let sum = 0
  trace.forEach((p, i) => {
    sum += p.power ?? 0
    if (i >= TERRAIN.SMOOTH_S) sum -= trace[i - TERRAIN.SMOOTH_S].power ?? 0
    out.push(heightOf(sum / Math.min(i + 1, TERRAIN.SMOOTH_S) / base))
  })
  return out
}

// How far the plan's ghost is from the rider, −1 (well behind) … 1 (well ahead), from the work gap.
export const ghostSpot = gapKj => (gapKj == null ? null : Math.max(-1, Math.min(1, -gapKj / TERRAIN.GHOST_KJ)))
