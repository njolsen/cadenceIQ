// Best efforts (CIQ-146): a ride's best 5-second, 1, 5, 8, 20 and 60-minute average power (5 s and
// 60 min since CIQ-201, for the power curve), and its two best
// 8-minute efforts that don't overlap (for a 2 × 8 FTP test), from its power samples. Pure; the
// server runs it on rides it reads samples for (.fit files, Garmin activity details), never on
// Strava (no streams are read).
//
// Saved on the activities row as best_efforts: { 5: W, 60: W, 300: W, 480: W, 1200: W, 3600: W, '480x2': [W, W] }
// (a duration is left out when the ride is shorter).

export const EFFORT_SECONDS = [5, 60, 300, 480, 1200, 3600]
const MIN_SECONDS = 60  // a ride under a minute has no efforts worth keeping
const HOLD_MAX = 10       // a reading holds until the next one for up to 10 s (smart recording)
const MAX_SECONDS = 86400 // a day; anything longer isn't one ride

// Timestamped readings [{ t: seconds, w: watts }] → watts for every second. A gap of up to
// HOLD_MAX seconds keeps the last reading; a longer one (a stop) counts as zero watts, so an
// effort is never joined across a café stop.
export function perSecond(points) {
  const pts = (points ?? [])
    .filter(p => Number.isFinite(p?.t) && Number.isFinite(p?.w) && p.w >= 0)
    .sort((a, b) => a.t - b.t)
  const out = []
  for (let i = 0; i < pts.length && out.length < MAX_SECONDS; i++) {
    const gap = i + 1 < pts.length ? Math.round(pts[i + 1].t - pts[i].t) : 1
    if (gap <= 0) continue // a duplicate second: the later reading wins
    for (let k = 0; k < gap && out.length < MAX_SECONDS; k++) out.push(k < HOLD_MAX ? pts[i].w : 0)
  }
  return out
}

// Every `secs`-long average, as an array (index = start second).
function rolling(watts, secs) {
  if (watts.length < secs) return []
  const avgs = new Array(watts.length - secs + 1)
  let sum = 0
  for (let i = 0; i < watts.length; i++) {
    sum += watts[i] - (i >= secs ? watts[i - secs] : 0)
    if (i >= secs - 1) avgs[i - secs + 1] = sum / secs
  }
  return avgs
}

// The two best non-overlapping `secs` efforts, best first, or null.
function bestPair(avgs, secs) {
  let bestBefore = -1, pair = null
  for (let j = secs; j < avgs.length; j++) {
    if (bestBefore < 0 || avgs[j - secs] > avgs[bestBefore]) bestBefore = j - secs
    const total = avgs[bestBefore] + avgs[j]
    if (!pair || total > pair.total) pair = { total, a: avgs[bestBefore], b: avgs[j] }
  }
  return pair ? [Math.round(Math.max(pair.a, pair.b)), Math.round(Math.min(pair.a, pair.b))] : null
}

// Per-second watts → best_efforts, or null when there's no power (all zero, or under a minute).
export function bestEfforts(watts) {
  if (!watts?.length || watts.length < MIN_SECONDS || !watts.some(w => w > 0)) return null
  const out = {}
  for (const secs of EFFORT_SECONDS) {
    const avgs = rolling(watts, secs)
    if (!avgs.length) continue
    out[secs] = Math.round(Math.max(...avgs))
    if (secs === 480) {
      const pair = bestPair(avgs, secs)
      if (pair) out['480x2'] = pair
    }
  }
  return Object.keys(out).length ? out : null
}

// A saved best_efforts value, checked: whole watts in range, or null. Anything else is dropped.
export function cleanEfforts(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const ok = w => Number.isFinite(w) && w > 0 && w <= 2500
  const out = {}
  for (const secs of EFFORT_SECONDS) if (ok(v[secs])) out[secs] = Math.round(v[secs])
  if (Array.isArray(v['480x2']) && v['480x2'].length === 2 && v['480x2'].every(ok)) out['480x2'] = v['480x2'].map(Math.round)
  return Object.keys(out).length ? out : null
}
