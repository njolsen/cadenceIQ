'use strict'

// Reads a .fit recording (any device: Garmin, Wahoo, Hammerhead, Zwift...) into the
// activity shape the app uses. Shared by the Zwift folder scan and manual uploads.

const FitParser = require('fit-file-parser').default
const { fmtTime, metersToMiles, metersToFeet, loadEfforts, loadPlatforms, loadRoutes, loadSeries } = require('./utils.cjs')

const MIN_SECONDS = 300 // recordings under 5 minutes aren't counted as rides

// Bytes 8–11 of every FIT file header read ".FIT".
function isFitFile(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 14 && buf.toString('ascii', 8, 12) === '.FIT'
}

// Normalized power from per-second power: 30 s rolling average, then the 4th-power mean.
function computeNP(records) {
  const powers = records.filter(r => r.power != null).map(r => r.power)
  if (powers.length < 30) return 0
  const W = 30
  const win = new Array(W).fill(0)
  let winSum = 0, sum4 = 0, n = 0
  for (let i = 0; i < powers.length; i++) {
    winSum = winSum - win[i % W] + powers[i]
    win[i % W] = powers[i]
    if (i >= W - 1) {
      const avg = winSum / W
      sum4 += avg * avg * avg * avg
      n++
    }
  }
  return n > 0 ? Math.round(Math.pow(sum4 / n, 0.25)) : 0
}

function parse(buf) {
  return new Promise(resolve => {
    const parser = new FitParser({ force: true, mode: 'list', lengthUnit: 'm', speedUnit: 'm/s' })
    parser.parse(buf, (err, data) => resolve(err ? null : data))
  })
}

// Local 'YYYY-MM-DD' of the ride's start. The activity message carries the device's local
// time next to UTC, which gives the rider's offset; without it, the server's timezone is used.
// timezone: the rider's (an IANA name) for files without local time, else the server's.
function localStartDate(start, activity, timezone) {
  const ts = activity?.timestamp, local = activity?.local_timestamp
  if (ts instanceof Date && local instanceof Date) {
    const offsetMs = local.getTime() - ts.getTime() // local_timestamp is local time written as if UTC
    return new Date(start.getTime() + offsetMs).toISOString().substring(0, 10)
  }
  if (timezone) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(start) } catch { /* not a timezone: the server's */ }
  }
  const d = start
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Where an outdoor ride went, second by second (CIQ-252). → [{ t (Unix s), lat, lon }], empty
// for a virtual ride (made-up places) or an unreadable file.
async function fitPositions(buf) {
  const data = isFitFile(buf) ? await parse(buf) : null
  if (!data) return []
  const { platformFromFit } = await loadPlatforms()
  if (platformFromFit(data.file_ids?.[0]?.manufacturer) || /virtual/i.test(data.sessions?.[0]?.sub_sport || '')) return []
  return (data.records || [])
    .filter(r => r.timestamp instanceof Date && Number.isFinite(r.position_lat) && Number.isFinite(r.position_long))
    .map(r => ({ t: r.timestamp.getTime() / 1000, lat: r.position_lat, lon: r.position_long }))
    .sort((a, b) => a.t - b.t)
}

// Returns null for files that aren't a usable ride (unreadable, no session, under 5 minutes).
async function rideFromFit(buf, { ftp, rideLoad, timezone }) {
  if (!isFitFile(buf)) return null
  const data = await parse(buf)
  const s = data?.sessions?.[0]
  if (!s) return null

  const movingSecs = Math.round(s.total_timer_time || s.total_elapsed_time || 0)
  if (movingSecs < MIN_SECONDS) return null
  const start = s.start_time instanceof Date ? s.start_time : null
  if (!start || isNaN(start)) return null

  const avgPower  = s.avg_power || 0
  // Many devices (Zwift included) don't write NP to the session — compute it from the records
  const normPower = s.normalized_power || computeNP(data.records || []) || avgPower
  const load = rideLoad({ seconds: movingSecs, normalizedPower: normPower, ftp, avgHr: s.avg_heart_rate || null })
  // Best 1 / 5 / 8 / 20-minute power from the records (CIQ-146), when the ride has power.
  const { perSecond, bestEfforts } = await loadEfforts()
  const efforts = bestEfforts(perSecond((data.records || [])
    .filter(r => r.timestamp instanceof Date && r.power != null)
    .map(r => ({ t: r.timestamp.getTime() / 1000, w: r.power }))))
  const sport = String(s.sport || 'cycling').toLowerCase()
  // The app that wrote the file (CIQ-172): Zwift, MyWhoosh or Rouvy make it an indoor platform's ride.
  const { platformFromFit, platformName } = await loadPlatforms()
  const platform = platformFromFit(data.file_ids?.[0]?.manufacturer)
  const virtual = Boolean(platform) || String(s.sub_sport || '').toLowerCase().includes('virtual')

  // Where it went (CIQ-247). A virtual ride's positions are made-up places: none is kept.
  const { routeFrom } = await loadRoutes()
  const { seriesFrom } = await loadSeries()
  const route = virtual ? null : routeFrom((data.records || []).map(r => [r.position_lat, r.position_long]))
  const series = seriesFrom((data.records || []).filter(r => r.timestamp instanceof Date).map(r => ({
    t: r.timestamp.getTime() / 1000, dist: r.distance, alt: r.enhanced_altitude ?? r.altitude, speed: r.enhanced_speed ?? r.speed,
    power: r.power, hr: r.heart_rate, cad: r.cadence, ...(virtual ? {} : { lat: r.position_lat, lon: r.position_long }),
  })))
  return {
    route,
    series,
    sport: sport === 'cycling' || sport === 'e_biking' ? 'cycling' : sport,
    sport_type: virtual ? 'virtual_ride' : sport,
    date: localStartDate(start, data.activity, timezone),
    start_time: start,
    moving_time_s: movingSecs,
    duration: fmtTime(movingSecs),
    distance_mi: metersToMiles(s.total_distance || 0),
    elevation_ft: metersToFeet(s.total_ascent || 0),
    calories: s.total_calories || 0,
    cadence: s.avg_cadence || 0,
    heart_rate: s.avg_heart_rate || 0,
    max_hr: s.max_heart_rate || 0,
    avg_power: avgPower,
    normalized_power: normPower && normPower !== avgPower ? normPower : null,
    est_tss: load.tss,
    tss_estimated: load.tssEstimated,
    tss_method: load.tssMethod,
    intensity_factor: load.intensityFactor,
    best_efforts: efforts,
    device: platformName(platform),
  }
}

module.exports = { rideFromFit, isFitFile, fitPositions }
