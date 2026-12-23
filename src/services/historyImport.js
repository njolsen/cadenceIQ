import { Unzip, UnzipInflate, unzipSync, gzipSync, strFromU8 } from 'fflate'
import { rideFileKind, isStravaCsv, stravaActivities, preSkip, judgeRide, IMPORT } from '../lib/exportArchive'
import { uploadRideFile } from './activitiesApi'
import { saveRides, loadUploadIds, loadUploadIdsMissing, ridesChanged } from './ridesApi'

// Ride history from an export file (CIQ-148). The archive is opened in the browser as a stream,
// so a Strava export full of photos never sits in memory: only its ride files (.fit, .gpx, .tcx,
// gzipped or not, inside zips inside zips) are kept, then sent one at a time to the server, which
// reads each like a .fit upload and keeps none. The rides are saved to `activities` as source
// 'upload' (external id = the start time), so running it again skips what's already in.

// file: a File / Blob (a .zip, or one ride file). → { files: [{ name, data, kind, gz }], strava }
export async function readArchive(file) {
  const files = [], csv = []
  const one = rideFileKind(file.name)
  if (one && one.kind !== 'zip') {
    files.push({ name: file.name, data: new Uint8Array(await file.arrayBuffer()), ...one })
    return { files, strava: null }
  }
  const nested = await streamZip(file, files, csv)
  for (const z of nested) openNested(z, files, csv, 1)
  return { files, strava: csv.length ? stravaActivities(csv[0]) : null }
}

// Reads the top-level zip chunk by chunk; returns the zips found inside it (opened after).
async function streamZip(file, files, csv) {
  const nested = [], waits = []
  const unzip = new Unzip(entry => {
    const kind = rideFileKind(entry.name)
    const wanted = kind || isStravaCsv(entry.name)
    if (!wanted) return // not started: fflate skips its bytes
    const chunks = []
    waits.push(new Promise((resolve, reject) => {
      entry.ondata = (err, chunk, final) => {
        if (err) return reject(new Error("Couldn't open the file. Is it a complete .zip?"))
        chunks.push(chunk)
        if (!final) return
        const data = join(chunks)
        if (!kind) csv.push(strFromU8(data))
        else if (kind.kind === 'zip') nested.push({ name: entry.name, data })
        else files.push({ name: entry.name, data, ...kind })
        resolve()
      }
    }))
    entry.start()
  })
  unzip.register(UnzipInflate)
  const reader = file.stream().getReader()
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      unzip.push(value)
    }
    unzip.push(new Uint8Array(0), true)
  } catch {
    throw new Error("Couldn't open the file. Is it a .zip from Garmin Connect or Strava?")
  }
  await Promise.all(waits)
  return nested
}

function openNested({ data }, files, csv, depth) {
  let entries
  try {
    entries = unzipSync(data, { filter: f => Boolean(rideFileKind(f.name)) || isStravaCsv(f.name) })
  } catch { return } // a broken inner zip: its rides can't be read, the rest go on
  for (const [name, bytes] of Object.entries(entries)) {
    const kind = rideFileKind(name)
    if (!kind) csv.push(strFromU8(bytes))
    else if (kind.kind === 'zip') { if (depth < IMPORT.MAX_DEPTH) openNested({ name, data: bytes }, files, csv, depth + 1) }
    else files.push({ name, data: bytes, ...kind })
  }
}

function join(chunks) {
  if (chunks.length === 1) return chunks[0]
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of chunks) { out.set(c, at); at += c.length }
  return out
}

// Sends the ride files and saves the rides. onProgress({ done, total }); signal: an AbortSignal
// (Stop): rides already saved stay. → results [{ name, status, reason?, text }].
export async function importRides({ files, strava, userId, ftp, timezone, since, onProgress, signal, wait = pause }) {
  const existing = await loadUploadIds(userId)
  const missing = await loadUploadIdsMissing(userId)
  const seen = new Set(), results = [], batch = []
  let done = 0, next = 0, saveError = null
  const total = files.length
  onProgress?.({ done, total })

  // A failed save stops the import; the rides in that batch read as not saved.
  async function flush() {
    if (!batch.length) return
    const rides = batch.splice(0)
    try {
      await saveRides(userId, rides)
    } catch {
      const lost = new Set(rides.map(a => String(a.id).replace(/^upload_/, '')))
      for (const r of results) if (r.status === 'added' && lost.has(r.id)) Object.assign(r, { status: 'failed', text: 'Not saved' })
      throw Object.assign(new Error('save failed'), { saveFailed: true })
    }
  }

  // The server's rate limit (CIQ-135): wait as long as it asks, then send the same file again.
  async function uploadWaiting(body) {
    for (;;) {
      try {
        return await uploadRideFile(body, ftp, timezone)
      } catch (e) {
        if (e.code !== 'rate_limited' || signal?.aborted) throw e
        onProgress?.({ done, total, waiting: e.retryAfter })
        await wait(e.retryAfter, signal)
        if (signal?.aborted) throw e
        onProgress?.({ done, total })
      }
    }
  }

  async function work() {
    while (next < files.length && !signal?.aborted && !saveError) {
      const f = files[next++]
      const skip = preSkip(f.name, strava, since)
      if (skip) results.push({ name: f.name, ...skip })
      else {
        try {
          const { activity } = await uploadWaiting(f.gz ? f.data : gzipSync(f.data))
          const verdict = judgeRide(activity, { since, existing, seen })
          if (verdict.status === 'added') { seen.add(verdict.id); batch.push(activity) }
          // Already in, but saved before routes (CIQ-247) or charts (CIQ-248) were kept: save it again.
          const id = String(activity.id).replace(/^upload_/, '')
          if (verdict.status === 'already') {
            const route = Boolean(activity.route) && missing.route.delete(id)
            const series = Boolean(activity.series) && missing.series.delete(id)
            if (route || series) {
              batch.push(activity)
              verdict.updated = true
              verdict.text = `${activity.date}: ${[route && 'route', series && 'charts'].filter(Boolean).join(' and ')} added`
            }
          }
          results.push({ name: f.name, ...verdict, text: verdict.text ?? `${activity.date} · ${activity.duration}` })
          if (batch.length >= IMPORT.BATCH) await flush()
        } catch (e) {
          if (e.saveFailed) { saveError = e; break }
          results.push(e.code === 'no_ride'
            ? { name: f.name, status: 'skipped', reason: 'noRide', text: 'No ride in it' }
            : { name: f.name, status: 'failed', text: e.message })
        }
      }
      onProgress?.({ done: ++done, total })
    }
  }

  await Promise.all(Array.from({ length: IMPORT.CONCURRENCY }, work))
  if (!saveError) await flush().catch(e => { saveError = e })
  if (results.some(r => r.status === 'added' || r.updated)) ridesChanged()
  if (saveError) {
    const err = new Error("Couldn't save the rides. Run it again: rides already in are skipped.")
    err.results = results
    throw err
  }
  return results
}

// Waits seconds (at least 1), or until the import is stopped.
function pause(seconds, signal) {
  return new Promise(resolve => {
    const id = setTimeout(resolve, Math.max(1, seconds || 60) * 1000)
    signal?.addEventListener('abort', () => { clearTimeout(id); resolve() }, { once: true })
  })
}
