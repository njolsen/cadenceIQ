// Pure, no imports: used by the browser (rides read from the database) and the API.
//
// One ride recorded by several sources (Zwift + a Garmin head unit + a Whoop strap)
// becomes one activity, so its training load is counted once everywhere.
//
// Two activities are the same ride when they come from different sources, start
// within START_WINDOW of each other and overlap for most of the longer one.
// Activities without a start time are never merged. Two activities from the same
// source are never merged: those are separate rides.

const START_WINDOW_MS = 15 * 60 * 1000
const MIN_OVERLAP     = 0.6   // share of the longer activity's duration

// Ties between equally good sources: a file with every second beats a summary.
const SOURCE_ORDER = ['zwift', 'upload', 'garmin', 'strava', 'whoop']

// Fields the primary takes from another source when it has no value of its own.
const FILL_FIELDS = ['heart_rate', 'max_hr', 'distance_mi', 'elevation_ft', 'cadence', 'calories', 'strain', 'device',
  'bike_id', 'gear_external_id', 'gear_id'] // which bike: lib/rideBikes.js

function interval(act) {
  if (!act.start_time) return null
  const start = new Date(act.start_time).getTime()
  if (!Number.isFinite(start)) return null
  return { start, end: start + (act.moving_time_s || 0) * 1000 }
}

export function sameRide(a, b) {
  const ia = interval(a), ib = interval(b)
  if (!ia || !ib) return false
  if (Math.abs(ia.start - ib.start) > START_WINDOW_MS) return false
  const longer = Math.max(ia.end - ia.start, ib.end - ib.start)
  if (longer <= 0) return false
  const overlap = Math.min(ia.end, ib.end) - Math.max(ia.start, ib.start)
  return overlap / longer >= MIN_OVERLAP
}

// Power first, then heart rate, then anything else (a Whoop strain-only workout).
function dataRank(act) {
  if (act.avg_power > 0) return 3
  if (act.heart_rate > 0) return 2
  return 1
}

function sourceRank(act) {
  const i = SOURCE_ORDER.indexOf(act.source)
  return i === -1 ? SOURCE_ORDER.length : i
}

function pickPrimary(group) {
  return [...group].sort((a, b) => dataRank(b) - dataRank(a) || sourceRank(a) - sourceRank(b))[0]
}

function isMissing(v) {
  return v == null || v === 0 || v === ''
}

function combine(group) {
  const primary = pickPrimary(group)
  const others  = group.filter(a => a !== primary).sort((a, b) => dataRank(b) - dataRank(a) || sourceRank(a) - sourceRank(b))
  const merged  = { ...primary }
  for (const field of FILL_FIELDS) {
    if (!isMissing(merged[field])) continue
    const donor = others.find(a => !isMissing(a[field]))
    if (donor) merged[field] = donor[field]
  }
  merged.sources    = [primary, ...others].map(a => a.source)
  merged.merged_ids = others.map(a => a.id)
  return merged
}

// Returns a new list in which each ride appears once. Every activity carries
// `sources` (its own source alone when nothing was merged into it). The kept
// activity's id, source and TSS are the primary's, so load is never added twice.
export function mergeActivities(activities) {
  const timed   = activities.filter(a => interval(a)).sort((a, b) => interval(a).start - interval(b).start)
  const untimed = activities.filter(a => !interval(a))

  const groups = []
  for (const act of timed) {
    const group = groups.find(g => !g.some(m => m.source === act.source) && g.some(m => sameRide(m, act)))
    if (group) group.push(act)
    else groups.push([act])
  }

  return [
    ...groups.map(g => (g.length === 1 ? { ...g[0], sources: [g[0].source] } : combine(g))),
    ...untimed.map(a => ({ ...a, sources: [a.source] })),
  ]
}

