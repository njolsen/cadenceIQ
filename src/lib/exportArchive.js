// Ride history from an export file (CIQ-148): which files in Garmin Connect's "Export your data",
// Strava's "Download your data" or a zipped folder of ride files are rides, and what the import says
// at the end. Pure; services/historyImport.js opens the archive and sends the rides.
import { toIsoDate } from './dates.js'

export const IMPORT = {
  HISTORY_YEARS: 2, // 'Last 2 years' (the default): what the app reads for fitness, as the Strava import did
  CONCURRENCY: 3,   // ride files read by the server at once
  BATCH: 50,        // rides saved per database write
  MAX_DEPTH: 2,     // zips inside zips (Garmin's export nests its files) opened this deep
}

// 'fit' | 'gpx' | 'tcx' (gz: true when gzipped, as in Strava's export) | 'zip' | null for anything
// else (photos, JSON, the export's other files, macOS's __MACOSX copies).
export function rideFileKind(name) {
  const path = String(name ?? '')
  const base = path.split('/').pop()
  if (!base || base.startsWith('._') || /(^|\/)__MACOSX\//.test(path)) return null
  const m = base.toLowerCase().match(/\.(fit|gpx|tcx|zip)(\.gz)?$/)
  if (!m || (m[1] === 'zip' && m[2])) return null
  return m[1] === 'zip' ? { kind: 'zip', gz: false } : { kind: m[1], gz: Boolean(m[2]) }
}

export const isStravaCsv = name => /(^|\/)activities\.csv$/i.test(String(name ?? ''))

// CSV text → rows of fields (quotes, doubled quotes and line breaks inside quotes, as Strava writes them).
export function parseCsv(text) {
  const rows = []
  let row = [], field = '', quoted = false
  const s = String(text ?? '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter(r => r.some(f => f !== ''))
}

const baseName = path => String(path ?? '').split('/').pop().toLowerCase()

// Strava's activities.csv → Map(file name → { type, date (ms or null) }), so runs, walks and
// rides older than the chosen range are skipped before they're sent.
export function stravaActivities(csvText) {
  const [head, ...rows] = parseCsv(csvText)
  const out = new Map()
  if (!head) return out
  const col = name => head.findIndex(h => h.trim().toLowerCase() === name)
  const file = col('filename'), type = col('activity type'), date = col('activity date')
  if (file < 0 || type < 0) return out
  for (const r of rows) {
    if (!r[file]) continue
    const ms = date >= 0 ? Date.parse(r[date]) : NaN
    out.set(baseName(r[file]), { type: r[type] ?? '', date: Number.isFinite(ms) ? ms : null })
  }
  return out
}

export const isRideType = type => /ride|cycl|bik/i.test(String(type ?? ''))

// The first day of the chosen range: 'two' = the last 2 years, 'all' = everything.
export function sinceDate(range, today) {
  if (range === 'all') return null
  const d = new Date(`${today}T12:00:00`)
  d.setFullYear(d.getFullYear() - IMPORT.HISTORY_YEARS)
  return toIsoDate(d)
}

// Before sending: skip a file Strava's list says isn't a ride, or is older than the range.
// → null to send it, else { status: 'skipped', reason }.
export function preSkip(name, strava, since) {
  const info = strava?.get(baseName(name))
  if (!info) return null
  if (!isRideType(info.type)) return { status: 'skipped', reason: 'notRide', text: `Not a ride (${info.type || 'no type'})` }
  // A day's margin: the list's dates are UTC, the ride's day is the rider's.
  if (since && info.date != null && info.date < Date.parse(`${since}T00:00:00Z`) - 86400000) return { status: 'skipped', reason: 'old', text: 'Older than the range' }
  return null
}

// After the server read it: the ride, or why it's skipped. existing / seen: Sets of external ids.
export function judgeRide(activity, { since, existing, seen }) {
  const id = String(activity.id).replace(/^upload_/, '')
  if (activity.sport !== 'cycling') return { status: 'skipped', reason: 'notRide', text: `Not a ride (${activity.sport.replace(/_/g, ' ')})` }
  if (since && activity.date < since) return { status: 'skipped', reason: 'old', text: 'Older than the range' }
  if (existing.has(id) || seen.has(id)) return { status: 'already', text: `${activity.date}: already in CadenceIQ` }
  return { status: 'added', id }
}

const REASONS = { notRide: 'not rides', old: 'older than the range', noRide: 'no ride in them' }

// results: [{ status: 'added' | 'already' | 'skipped' | 'failed', reason? }] → the line to show.
export function importSummary(results) {
  const count = f => results.filter(f).length
  const added = count(r => r.status === 'added'), already = count(r => r.status === 'already')
  const failed = count(r => r.status === 'failed')
  const parts = [`Added ${added} ride${added === 1 ? '' : 's'}`]
  if (already) parts.push(`${already} already in`)
  for (const [reason, words] of Object.entries(REASONS)) {
    const n = count(r => r.status === 'skipped' && r.reason === reason)
    if (n) parts.push(`${n} ${words}`)
  }
  if (failed) parts.push(`${failed} couldn't be read`)
  return { text: parts.join(' · '), added, failed, ok: failed === 0 }
}

// waiting: seconds the server asked to wait (its rate limit, CIQ-135).
export const importProgress = (done, total, waiting) => (!total ? 'Opening the file…'
  : waiting ? `Adding rides: ${done} of ${total}, paused ${waiting} s (the server asked to slow down)`
  : `Adding rides: ${done} of ${total}`)
