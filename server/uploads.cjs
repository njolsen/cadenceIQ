'use strict'

// .fit files the rider uploads by hand. Kept in data/uploads/ (gitignored, personal data)
// on the machine running the API, until activities move to the database (CIQ-12).
// Each file is saved as <start time in ms>.fit, so the same ride uploaded twice, even
// re-exported from another app, is recognized as a duplicate instead of counted again.

// History imports (CIQ-148) send .gpx / .tcx too, and any file gzipped: a .gpx or .tcx is read,
// never kept (the app saves the ride to the database).

const fs   = require('fs')
const path = require('path')
const zlib = require('zlib')
const { loadTss, loadTracks, fmtTime, metersToMiles, metersToFeet } = require('./utils.cjs')
const { rideFromFit, isFitFile } = require('./fit.cjs')

const MAX_UNZIPPED = 64 * 1024 * 1024 // a gzipped file may open to at most this (no zip bombs)
const isGzip = buf => Buffer.isBuffer(buf) && buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b

const UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads')
const cache = new Map() // file + FTP → activity

function toActivity(ride, file, kind = 'fit') {
  const label = ride.device ? `${ride.device} ride` // an indoor platform's file (CIQ-172)
    : ride.sport_type === 'virtual_ride' ? 'Indoor ride'
    : ride.sport === 'cycling' ? 'Ride'
    : ride.sport.charAt(0).toUpperCase() + ride.sport.slice(1).replace(/_/g, ' ')
  return { ...ride, id: `upload_${path.basename(file, '.fit')}`, source: 'upload', name: `${label} · uploaded .${kind}` }
}

// A .gpx / .tcx file's text → a ride in the same shape as rideFromFit(), or null.
async function rideFromTrack(text, { ftp, rideLoad, timezone }) {
  const { readTrack, localDate } = await loadTracks()
  const t = readTrack(text)
  if (!t) return null
  const load = rideLoad({ seconds: t.movingSeconds, normalizedPower: t.normalizedPower || t.avgPower, ftp, avgHr: t.hr || null })
  return {
    route: t.route,
    series: t.series,
    sport: t.sport,
    sport_type: t.virtual ? 'virtual_ride' : t.sport,
    date: localDate(t.start, timezone),
    start_time: new Date(t.start),
    moving_time_s: t.movingSeconds,
    duration: fmtTime(t.movingSeconds),
    distance_mi: metersToMiles(t.distanceM),
    elevation_ft: metersToFeet(t.climbM),
    calories: 0,
    cadence: t.cadence,
    heart_rate: t.hr,
    max_hr: t.maxHr,
    avg_power: t.avgPower,
    normalized_power: t.normalizedPower && t.normalizedPower !== t.avgPower ? t.normalizedPower : null,
    est_tss: load.tss,
    tss_estimated: load.tssEstimated,
    tss_method: load.tssMethod,
    intensity_factor: load.intensityFactor,
    best_efforts: t.efforts,
    device: null,
  }
}

// A readable file with no ride in it (too short, or not an activity: a Garmin export holds others).
const noRide = message => Object.assign(new Error(message), { code: 'no_ride' })

// The body as sent → the file's bytes: a gzipped file (a Strava export's .fit.gz, or the app's
// compressed .gpx / .tcx) is opened, up to MAX_UNZIPPED.
function openBody(buf) {
  if (!isGzip(buf)) return buf
  try { return zlib.gunzipSync(buf, { maxOutputLength: MAX_UNZIPPED }) }
  catch { throw new Error("Couldn't open that compressed file.") }
}

async function readUpload(file, ftp, rideLoad) {
  const key = `${file}|${JSON.stringify(ftp)}`
  if (cache.has(key)) return cache.get(key)
  let buf
  try { buf = fs.readFileSync(path.join(UPLOAD_DIR, file)) } catch { return null }
  const ride = await rideFromFit(buf, { ftp, rideLoad })
  const activity = ride ? toActivity(ride, file) : null
  cache.set(key, activity)
  return activity
}

// → { activity, duplicate } or throws an Error whose message is safe to show the rider.
// keep: false only reads the ride (the hosted server has no disk; the app saves the
// activity to the database either way).
// timezone: the rider's, for files that carry only UTC times (.gpx / .tcx, some .fit).
async function saveUpload(body, ftp, { keep = true, timezone = null } = {}) {
  const buf = openBody(body)
  const { rideLoad } = await loadTss()
  if (!isFitFile(buf)) {
    const { trackKind } = await loadTracks()
    const text = Buffer.isBuffer(buf) ? buf.toString('utf8') : ''
    const kind = trackKind(text)
    if (!kind) throw new Error("That isn't a .fit, .gpx or .tcx file. Export the original recording from your device or app.")
    const ride = await rideFromTrack(text, { ftp, rideLoad, timezone })
    if (!ride) throw noRide("Couldn't read a ride from that file (it may be shorter than 5 minutes or have no times).")
    return { activity: toActivity(ride, `${ride.start_time.getTime()}.fit`, kind), duplicate: false }
  }
  const ride = await rideFromFit(buf, { ftp, rideLoad, timezone })
  if (!ride) throw noRide("Couldn't read a ride from that file (it may be shorter than 5 minutes or have no recording).")

  const file = `${ride.start_time.getTime()}.fit`
  if (!keep) return { activity: toActivity(ride, file), duplicate: false }
  const target = path.join(UPLOAD_DIR, file)
  const duplicate = fs.existsSync(target)
  if (!duplicate) {
    try {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true })
      fs.writeFileSync(target, buf)
    } catch (e) {
      console.error('[Upload] could not save file:', e.code) // code only: messages include local paths
      throw new Error("Couldn't save the file on the server.")
    }
  }
  return { activity: toActivity(ride, file), duplicate }
}

async function getUploadedActivities(startDate, endDate, ftp) {
  let files
  try { files = fs.readdirSync(UPLOAD_DIR).filter(f => f.endsWith('.fit')) }
  catch { return { activities: [] } } // nothing uploaded yet
  const { rideLoad } = await loadTss()
  const all = await Promise.all(files.map(f => readUpload(f, ftp, rideLoad)))
  const activities = all.filter(a => a && (!startDate || a.date >= startDate) && (!endDate || a.date <= endDate))
  return { activities }
}

module.exports = { saveUpload, getUploadedActivities, openBody }
