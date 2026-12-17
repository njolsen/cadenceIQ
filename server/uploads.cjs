'use strict'

// .fit files the rider uploads by hand. Kept in data/uploads/ (gitignored, personal data)
// on the machine running the API, until activities move to the database (CIQ-12).
// Each file is saved as <start time in ms>.fit, so the same ride uploaded twice, even
// re-exported from another app, is recognized as a duplicate instead of counted again.

const fs   = require('fs')
const path = require('path')
const { loadTss } = require('./utils.cjs')
const { rideFromFit, isFitFile } = require('./fit.cjs')

const UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads')
const cache = new Map() // file + FTP → activity

function toActivity(ride, file) {
  const label = ride.device ? `${ride.device} ride` // an indoor platform's file (CIQ-172)
    : ride.sport_type === 'virtual_ride' ? 'Indoor ride'
    : ride.sport === 'cycling' ? 'Ride'
    : ride.sport.charAt(0).toUpperCase() + ride.sport.slice(1).replace(/_/g, ' ')
  return { ...ride, id: `upload_${path.basename(file, '.fit')}`, source: 'upload', name: `${label} · uploaded .fit` }
}

async function readUpload(file, ftp, rideLoad) {
  const key = `${file}|${ftp}`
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
async function saveUpload(buf, ftp, { keep = true } = {}) {
  if (!isFitFile(buf)) throw new Error("That isn't a .fit file. Export the original recording from your device or app.")
  const { rideLoad } = await loadTss()
  const ride = await rideFromFit(buf, { ftp, rideLoad })
  if (!ride) throw new Error("Couldn't read a ride from that file (it may be shorter than 5 minutes or have no recording).")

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

module.exports = { saveUpload, getUploadedActivities }
