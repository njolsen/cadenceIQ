// A ride's chart series (CIQ-248): the recording thinned to at most SERIES.POINTS points, for the
// ride page's charts and the point on its map. Pure: the server readers (.fit, .gpx / .tcx), the
// ride page's API and the tests use it. Kept in `activities.series` for rides read from a file;
// a CadenceIQ ride's is made from its own recording when the page is opened. Never for Strava.
//
//   samples: [{ t (Unix s), dist (m), alt (m), speed (m/s), power, hr, cad, lat, lon }], any missing
//   → { v: 1, t: [s from the start], dist?, alt?, speed?, power?, hr?, cad?, lat?, lon? }
//     columns of one length; a column with nothing in it is left out. Or null.

export const SERIES = {
  POINTS: 500,
  MIN_SAMPLES: 30,
  MAX_GAP_S: 30,    // a gap longer than this is a stop: no speed is worked out across it
}

export const SERIES_COLUMNS = ['t', 'dist', 'alt', 'speed', 'power', 'hr', 'cad', 'lat', 'lon']
const DECIMALS = { t: 0, dist: 0, alt: 1, speed: 2, power: 0, hr: 0, cad: 0, lat: 5, lon: 5 }
const round = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d)
const num = v => (Number.isFinite(v) ? v : null)
const mean = list => {
  const real = list.filter(v => v != null)
  return real.length ? real.reduce((a, b) => a + b, 0) / real.length : null
}

export function seriesFrom(samples) {
  const list = (samples ?? []).filter(s => Number.isFinite(s?.t)).sort((a, b) => a.t - b.t)
  if (list.length < SERIES.MIN_SAMPLES) return null
  // Speed from the distance covered, for recordings that carry none.
  const speeds = list.map((s, i) => {
    if (Number.isFinite(s.speed)) return s.speed
    const a = list[i - 1]
    if (!a || !Number.isFinite(s.dist) || !Number.isFinite(a.dist)) return null
    const gap = s.t - a.t
    return gap > 0 && gap <= SERIES.MAX_GAP_S ? Math.max(0, s.dist - a.dist) / gap : null
  })
  const size = Math.max(1, list.length / SERIES.POINTS)
  const out = { v: 1 }
  for (const k of SERIES_COLUMNS) out[k] = []
  for (let from = 0; Math.round(from) < list.length; from += size) {
    const a = Math.round(from), b = Math.max(a + 1, Math.min(list.length, Math.round(from + size)))
    const bucket = list.slice(a, b)
    const middle = bucket[Math.floor(bucket.length / 2)]
    const at = {
      t: bucket[0].t - list[0].t,
      dist: num(middle.dist),
      alt: mean(bucket.map(s => num(s.alt))),
      speed: mean(speeds.slice(a, b)),
      power: mean(bucket.map(s => num(s.power))),
      hr: mean(bucket.map(s => (s.hr > 0 ? s.hr : null))),
      cad: mean(bucket.map(s => num(s.cad))),
      // A real position, never an average of two places.
      lat: Number.isFinite(middle.lat) && Number.isFinite(middle.lon) ? middle.lat : null,
      lon: Number.isFinite(middle.lat) && Number.isFinite(middle.lon) ? middle.lon : null,
    }
    for (const k of SERIES_COLUMNS) out[k].push(round(at[k], DECIMALS[k]))
  }
  for (const k of SERIES_COLUMNS) if (k !== 't' && out[k].every(v => v == null)) delete out[k]
  return out
}

export const isSeries = s => s?.v === 1 && Array.isArray(s.t) && s.t.length > 1
