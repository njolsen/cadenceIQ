'use strict'

// Rides done in CadenceIQ's ride view go to the rider's Strava (CIQ-208). The browser builds the
// FIT file from the saved recording (lib/ride/rideRecord.js) and posts it here; the server checks
// the ride is one of this rider's own CadenceIQ rides and hands it to Strava's uploads API, which
// needs the activity:write scope (riders connected before CIQ-208 reconnect once).
//
// Strava processes an upload in the background, so the browser asks again (GET) until it has an
// activity id. What was sent is kept on the ride as raw.strava = { uploadId, activityId, at }, so
// a ride is never sent twice; Strava's own "duplicate of activity N" counts as sent. The ids go
// when the rider disconnects Strava (forgetSentRides).

const { stravaRequest, stravaScope, currentRider } = require('./strava.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { debugLog } = require('./utils.cjs')

const MAX_BYTES = 4 * 1024 * 1024 // a 6-hour ride is about 300 kB
const EXTERNAL_ID = /^\d{10,16}$/  // a CadenceIQ ride's start in ms

const canUpload = scope => String(scope || '').split(',').includes('activity:write')

const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra })

// Strava's answer to an upload (POST /uploads or GET /uploads/:id) → what the app shows.
//   sent:       the activity exists on Strava (activityId)
//   processing: Strava is still reading the file (uploadId: ask again)
//   failed:     Strava couldn't take it (error: Strava's words, shortened)
function uploadState(u) {
  if (u?.activity_id) return { state: 'sent', uploadId: String(u.id_str ?? u.id), activityId: String(u.activity_id) }
  const error = String(u?.error || '')
  const dup = error.match(/duplicate of\D*(\d{5,})/i)
  if (dup) return { state: 'sent', uploadId: String(u.id_str ?? u.id), activityId: dup[1], duplicate: true }
  if (error) return { state: 'failed', uploadId: u?.id != null ? String(u.id_str ?? u.id) : null, error: error.replace(/<[^>]*>/g, '').slice(0, 160) }
  return { state: 'processing', uploadId: String(u?.id_str ?? u?.id) }
}

async function ownRide(db, userId, externalId) {
  const { data, error } = await db.from('activities')
    .select('id, name, raw')
    .eq('user_id', userId).eq('source', 'cadenceiq').eq('external_id', externalId)
    .maybeSingle()
  if (error) throw new Error('Could not read the ride')
  if (!data) throw fail(404, 'Not one of your CadenceIQ rides')
  return data
}

async function remember(db, userId, row, result) {
  const strava = { uploadId: result.uploadId ?? null, activityId: result.activityId ?? null, at: new Date().toISOString() }
  const { error } = await db.from('activities').update({ raw: { ...(row.raw ?? {}), strava } })
    .eq('id', row.id).eq('user_id', userId)
  if (error) debugLog('[Strava upload] not recorded on the ride:', error.message)
}

// Who's asking and whether Strava will take a ride from them. Throws 409 (not connected),
// 403 code 'scope' (connected without activity:write), 503 (no database to check the ride).
async function checkRider(deps) {
  const { db = getAdmin(), rider = await currentRider(), scope = await stravaScope() } = deps
  if (!rider.connected) throw fail(409, 'Strava is not connected')
  if (!canUpload(scope)) throw fail(403, 'Reconnect Strava to let CadenceIQ add rides there', { code: 'scope' })
  if (!db || !rider.userId) throw fail(503, 'Sending rides to Strava needs the database')
  return { db, userId: rider.userId }
}

// POST /api/strava/upload/:externalId with the FIT file as the body.
async function sendRide(externalId, fit, deps = {}) {
  if (!EXTERNAL_ID.test(externalId)) throw fail(400, 'Ride id required')
  if (!fit?.length || fit.length > MAX_BYTES) throw fail(400, 'A FIT file of up to 4 MB is required')
  const { db, userId } = await checkRider(deps)
  const row = await ownRide(db, userId, externalId)
  const sent = row.raw?.strava
  if (sent?.activityId) return { state: 'sent', uploadId: sent.uploadId ?? null, activityId: sent.activityId, already: true }

  const form = new FormData()
  form.set('file', new Blob([fit], { type: 'application/octet-stream' }), `cadenceiq-${externalId}.fit`)
  form.set('data_type', 'fit')
  form.set('name', String(row.name || 'Indoor ride').slice(0, 100))
  form.set('description', 'Ridden in CadenceIQ')
  form.set('trainer', '1')
  form.set('external_id', `cadenceiq-${externalId}`)
  const request = deps.request ?? stravaRequest
  const result = uploadState(await request('/uploads', { method: 'POST', body: form }))
  if (result.state !== 'failed') await remember(db, userId, row, result)
  return result
}

// GET /api/strava/upload/:externalId?upload=<id>: how Strava is getting on with the upload.
async function uploadStatus(externalId, uploadId, deps = {}) {
  if (!EXTERNAL_ID.test(externalId) || !/^\d{1,20}$/.test(String(uploadId || ''))) throw fail(400, 'Ride and upload id required')
  const { db, userId } = await checkRider(deps)
  const row = await ownRide(db, userId, externalId)
  if (row.raw?.strava?.activityId) return { state: 'sent', uploadId: row.raw.strava.uploadId, activityId: row.raw.strava.activityId }
  if (row.raw?.strava?.uploadId !== String(uploadId)) throw fail(404, 'Not this ride’s upload')
  const request = deps.request ?? stravaRequest
  const result = uploadState(await request(`/uploads/${uploadId}`))
  if (result.state === 'sent') await remember(db, userId, row, result)
  return result
}

// Disconnecting Strava (or access removed there): the Strava ids kept on CadenceIQ rides go too.
// Only a link to the rider's own activity, so a failure is logged, never blocks the disconnect.
async function forgetSentRides(db, userId) {
  try {
    if (!db || !userId) return
    const { data, error } = await db.from('activities').select('id, raw')
      .eq('user_id', userId).eq('source', 'cadenceiq').not('raw->strava', 'is', null)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      const { strava: _gone, ...raw } = row.raw ?? {}
      const { error: e } = await db.from('activities').update({ raw }).eq('id', row.id).eq('user_id', userId)
      if (e) throw new Error(e.message)
    }
  } catch (e) {
    debugLog('[Strava] sent ride ids not cleared:', e.message)
  }
}

function sendError(res, err) {
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) })
  if (err.status === 503) return res.status(503).json({ error: err.message })
  console.error('/api/strava/upload error:', err.message)
  res.status(502).json({ error: err.message })
}

module.exports = { sendRide, uploadStatus, uploadState, forgetSentRides, canUpload, sendError, MAX_BYTES }
