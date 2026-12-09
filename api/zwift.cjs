'use strict'

const fs = require('fs')
const path = require('path')
const os = require('os')
const { loadTss, debugLog } = require('./utils.cjs')
const { rideFromFit } = require('./fit.cjs')

const ZWIFT_DIR = path.join(os.homedir(), 'Documents', 'Zwift', 'Activities')
// What responses say instead of ZWIFT_DIR: the absolute path holds the account's home folder.
const ZWIFT_DIR_LABEL = 'Documents/Zwift/Activities'

// A generic message for responses and logs; the detail (with the path) goes to debugLog only.
function readDirError(e) {
  debugLog('Zwift folder read failed:', e.message)
  return e.code === 'ENOENT' ? 'No Zwift Activities folder found' : "Couldn't read the Zwift Activities folder"
}

// In-memory cache: file + FTP → parsed activity (TSS depends on FTP)
const cache = new Map()

async function parseFitFile(filePath, ftp, rideLoad) {
  const cacheKey = `${filePath}|${ftp}`
  if (cache.has(cacheKey)) return cache.get(cacheKey)
  let buf
  try { buf = fs.readFileSync(filePath) } catch { return null }
  const ride = await rideFromFit(buf, { ftp, rideLoad })
  if (!ride) return null
  const filename = path.basename(filePath, '.fit')
  const result = {
    ...ride,
    id: `zwift_${filename}`,
    source: 'zwift',
    name: 'Zwift · Virtual Ride',
    sport_type: 'virtual_ride',
    date: filename.substring(0, 10), // Zwift names files by local start time: YYYY-MM-DD-HH-MM-SS
  }
  cache.set(cacheKey, result)
  return result
}

function getZwiftStatus() {
  try {
    const count = fs.readdirSync(ZWIFT_DIR).filter(f => f.endsWith('.fit')).length
    return { found: true, count }
  } catch (e) {
    readDirError(e)
    return { found: false, count: 0 }
  }
}

async function getZwiftActivities(startDate, endDate, ftp) {
  let files
  try {
    files = fs.readdirSync(ZWIFT_DIR)
  } catch (e) {
    return { activities: [], error: readDirError(e) }
  }

  // Filter .fit files within the date range using filename date
  const fitFiles = files
    .filter(f => f.endsWith('.fit') && f.length >= 10)
    .filter(f => {
      const d = f.substring(0, 10)
      return (!startDate || d >= startDate) && (!endDate || d <= endDate)
    })
    .map(f => path.join(ZWIFT_DIR, f))

  const { rideLoad } = await loadTss()
  const results = await Promise.all(fitFiles.map(fp => parseFitFile(fp, ftp, rideLoad)))
  const activities = results.filter(Boolean)

  return { activities, count: activities.length, dir: ZWIFT_DIR_LABEL }
}

module.exports = { getZwiftActivities, getZwiftStatus }
