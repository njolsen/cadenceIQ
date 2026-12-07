'use strict'

const fs = require('fs')
const path = require('path')
const os = require('os')
const FitParser = require('../node_modules/fit-file-parser/dist/cjs/fit-parser.js').default
const { fmtTime, metersToMiles, metersToFeet, inferIntensity, estTSS } = require('./utils.cjs')

// Compute normalized power from per-second power records (30s rolling average, 4th power mean)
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

const ZWIFT_DIR = path.join(os.homedir(), 'Documents', 'Zwift', 'Activities')

// In-memory cache: filename → parsed activity
const cache = new Map()

function localIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// Parse a raw FIT buffer. Used both for local file scanning and uploaded files.
// dateOverride: ISO string (YYYY-MM-DD) to use instead of deriving from start_time (Zwift filenames are authoritative)
// source/idPrefix: how to tag the resulting activity
function parseFitBuffer(buf, ftp, { dateOverride = null, source = 'upload', idPrefix = 'upload' } = {}) {
  return new Promise((resolve) => {
    const parser = new FitParser({ force: true, mode: 'list', lengthUnit: 'm', speedUnit: 'm/s' })
    parser.parse(buf, (err, data) => {
      if (err || !data?.sessions?.length) return resolve(null)
      const s = data.sessions[0]

      const startDt = s.start_time
      const dateStr = dateOverride
        ?? (startDt instanceof Date && !isNaN(startDt) ? localIso(startDt) : null)
      if (!dateStr) return resolve(null)

      const movingSecs = Math.round(s.total_timer_time || s.total_elapsed_time || 0)
      if (movingSecs < 300) return resolve(null)

      const avgPower  = s.avg_power || 0
      const normPower = computeNP(data.records || []) || avgPower
      const tss       = estTSS(movingSecs, normPower, ftp)
      const intensity = inferIntensity(avgPower, ftp)
      const ifVal     = ftp > 0 && normPower > 0 ? parseFloat((normPower / ftp).toFixed(3)) : null

      // Detect sport — sub_sport 'virtual_activity' = Zwift-style indoor ride
      const fitSport    = (s.sport || 'cycling').toLowerCase()
      const fitSubSport = (s.sub_sport || '').toLowerCase()
      const isVirtual   = fitSubSport.includes('virtual') || source === 'zwift'
      const sportType   = isVirtual ? 'virtual_ride' : fitSport
      const name        = source === 'zwift' ? 'Zwift · Virtual Ride'
                        : isVirtual          ? 'Indoor · Virtual Ride'
                        : `${fitSport.charAt(0).toUpperCase() + fitSport.slice(1)} · Uploaded`

      // Stable ID: use start timestamp so same file uploaded twice deduplicates
      const ts = startDt instanceof Date ? startDt.getTime() : Date.now()
      const id = `${idPrefix}_${ts}`

      resolve({
        id,
        source,
        name,
        sport: fitSport,
        sport_type: sportType,
        date: dateStr,
        start_time: startDt,
        moving_time_s: movingSecs,
        duration: fmtTime(movingSecs),
        distance_mi: metersToMiles(s.total_distance || 0),
        elevation_ft: metersToFeet(s.total_ascent || 0),
        calories: s.total_calories || 0,
        cadence: s.avg_cadence || 0,
        heart_rate: s.avg_heart_rate || 0,
        avg_power: avgPower,
        normalized_power: normPower !== avgPower ? normPower : null,
        intensity,
        est_tss: tss,
        intensity_factor: ifVal,
      })
    })
  })
}

function parseFitFile(filePath, ftp) {
  if (cache.has(filePath)) return Promise.resolve(cache.get(filePath))
  let buf
  try { buf = fs.readFileSync(filePath) } catch { return Promise.resolve(null) }
  const filename    = path.basename(filePath, '.fit')
  const dateOverride = filename.substring(0, 10) // Zwift filenames are local-time YYYY-MM-DD
  return parseFitBuffer(buf, ftp, { dateOverride, source: 'zwift', idPrefix: `zwift_${filename}` })
    .then(result => { if (result) cache.set(filePath, result); return result })
}

async function getZwiftActivities(startDate, endDate, ftp = 260) {
  let files
  try {
    files = fs.readdirSync(ZWIFT_DIR)
  } catch (e) {
    if (e.code === 'ENOENT') {
      return { activities: [], error: 'Zwift Activities folder not found — is Zwift installed?' }
    }
    if (e.code === 'EPERM' || e.code === 'EACCES') {
      return { activities: [], error: 'Permission denied reading Zwift Activities — grant Full Disk Access to Terminal in System Settings › Privacy & Security, then restart the dev server' }
    }
    return { activities: [], error: `Cannot read Zwift directory: ${e.message}` }
  }

  // Filter .fit files within the date range using filename date
  const fitFiles = files
    .filter(f => f.endsWith('.fit') && f.length >= 10)
    .filter(f => {
      const d = f.substring(0, 10)
      return (!startDate || d >= startDate) && (!endDate || d <= endDate)
    })
    .map(f => path.join(ZWIFT_DIR, f))

  const results = await Promise.all(fitFiles.map(fp => parseFitFile(fp, ftp)))
  const activities = results.filter(Boolean)

  return { activities, count: activities.length, dir: ZWIFT_DIR }
}

module.exports = { getZwiftActivities, parseFitBuffer }
