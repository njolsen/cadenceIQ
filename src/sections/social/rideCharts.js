// The ride page's charts (CIQ-248): a ride's chart series (lib/rideSeries.js) in the rider's
// units, against distance (or time, indoors and without one). Pure.

const M_PER_MI = 1609.344

const hms = s => {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = Math.round(s) % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

// Missing distances take the one before, so the axis never runs backwards.
const filled = values => values.reduce((out, v) => [...out, v ?? out.at(-1) ?? 0], [])

// → { x, axis(v), charts: [{ key, label, unit, color, values }] }. A chart only for what was sent.
export function rideCharts(series, units) {
  const metric = units === 'metric'
  const byDistance = Boolean(series.dist) && Math.max(...filled(series.dist)) > 0
  const x = byDistance ? filled(series.dist).map(m => m / (metric ? 1000 : M_PER_MI)) : series.t
  const axis = byDistance ? v => `${v.toFixed(1)} ${metric ? 'km' : 'mi'}` : hms
  const chart = (key, label, unit, color, convert) =>
    series[key] && { key, label, unit, color, values: series[key].map(v => (v == null ? null : convert(v))) }
  const charts = [
    chart('alt', 'Elevation', metric ? 'm' : 'ft', 'var(--color-icon)', v => Math.round(metric ? v : v * 3.28084)),
    chart('speed', 'Speed', metric ? 'km/h' : 'mph', 'var(--color-blue)', v => Math.round(v * (metric ? 3.6 : 2.236936) * 10) / 10),
    chart('power', 'Power', 'W', 'var(--color-medium-text)', v => Math.round(v)),
    chart('hr', 'Heart rate', 'bpm', 'var(--color-bad)', v => Math.round(v)),
    chart('cad', 'Cadence', 'rpm', 'var(--color-faint)', v => Math.round(v)),
  ].filter(c => c && c.values.some(v => v != null))
  return { x, byDistance, axis, time: i => hms(series.t[i]), charts }
}

// The point nearest a share (0 to 1) of the way along the axis.
export function indexAt(x, share) {
  const want = x[0] + Math.min(1, Math.max(0, share)) * (x.at(-1) - x[0])
  let lo = 0, hi = x.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (x[mid] < want) lo = mid + 1
    else hi = mid
  }
  return lo > 0 && want - x[lo - 1] < x[lo] - want ? lo - 1 : lo
}

// The line and the area under it in a w × h box; a missing value breaks them.
export function chartPaths(x, values, w, h, fromZero = false) {
  const real = values.filter(v => v != null)
  const lo = fromZero ? 0 : Math.min(...real)
  const span = (Math.max(...real) - lo) || 1
  const xSpan = (x.at(-1) - x[0]) || 1
  const px = i => ((x[i] - x[0]) / xSpan) * w
  const py = v => h - 3 - ((v - lo) / span) * (h - 6)
  const pieces = []
  let piece = []
  values.forEach((v, i) => {
    if (v == null) {
      if (piece.length) pieces.push(piece)
      piece = []
    } else piece.push([px(i).toFixed(1), py(v).toFixed(1)])
  })
  if (piece.length) pieces.push(piece)
  const line = pieces.map(p => `M${p.map(q => q.join(' ')).join('L')}`).join('')
  const area = pieces.map(p => `M${p[0][0]} ${h}L${p.map(q => q.join(' ')).join('L')}L${p.at(-1)[0]} ${h}Z`).join('')
  return { line, area }
}

// Best efforts (lib/bestEfforts.js) as tiles: [{ label, watts }].
const EFFORT_LABELS = [[5, '5 s'], [60, '1 min'], [300, '5 min'], [480, '8 min'], [1200, '20 min'], [3600, '60 min']]
export const effortList = efforts => EFFORT_LABELS.filter(([s]) => efforts?.[s]).map(([s, label]) => ({ label, watts: efforts[s] }))
