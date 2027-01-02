import { supabase } from './supabase'
import { toIsoDate } from '../lib/dates'
import { startConnect } from './oauthConnect'
import { stravaActivityRow, upsertBatches } from '../lib/activityRows'
import { apiFetch } from './apiFetch'

// Strava connect (OAuth runs on the Express server, which keeps the tokens) and the
// history import into the `activities` table. The server fetches and scores the rides;
// this file saves them for the signed-in user, so row-level security applies.
// Re-importing is safe: rows are upserted on (user_id, source, external_id).

const HISTORY_YEARS = 2
const OVERLAP_DAYS  = 2   // re-fetch a little before the newest saved ride, to catch late uploads and edits
const CHUNK         = 500

export async function getStravaStatus() {
  const r = await apiFetch('/api/strava/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Leaves the app for Strava's consent page (see oauthConnect.js). Throws with a message to show.
export function connectStrava() {
  return startConnect('strava')
}

export async function disconnectStrava() {
  const r = await apiFetch('/api/strava/disconnect', { method: 'POST' })
  if (!r.ok) throw new Error('Could not disconnect Strava')
}

// How much Strava history is saved: { count, newest (ISO time) | null }.
export async function stravaImportSummary(userId) {
  if (!supabase || !userId) return null
  const [{ count, error: countError }, { data, error }] = await Promise.all([
    supabase.from('activities').select('id', { count: 'exact', head: true }).eq('source', 'strava'),
    supabase.from('activities').select('start_time').eq('source', 'strava').order('start_time', { ascending: false }).limit(1),
  ])
  if (countError || error) throw new Error("Couldn't read saved Strava rides")
  return { count: count ?? 0, newest: data?.[0]?.start_time ?? null }
}

// Saves every Strava activity since the newest one already saved (the last 2 years the
// first time). → { saved, summary }. Throws with a message to show.
export async function importStravaHistory(userId, ftp) {
  if (!supabase || !userId) throw new Error('Sign in to save your ride history')
  const before = await stravaImportSummary(userId)

  // Once per browser, the whole window again: rides saved before routes were kept get theirs.
  const routesDone = `ciq_strava_routes_${userId}`
  let since
  if (before.newest && globalThis.localStorage?.getItem(routesDone)) {
    since = new Date(before.newest)
    since.setDate(since.getDate() - OVERLAP_DAYS)
  } else {
    since = new Date()
    since.setFullYear(since.getFullYear() - HISTORY_YEARS)
  }

  const params = new URLSearchParams({ since: toIsoDate(since) })
  if (ftp) params.set('ftp', ftp)
  const r = await apiFetch(`/api/strava/history?${params}`)
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body.error || "Can't reach the CadenceIQ server")

  const rows = (body.activities ?? []).map(a => stravaActivityRow(userId, a))
  let done = 0
  for (const batch of upsertBatches(rows)) {
    for (let i = 0; i < batch.length; i += CHUNK) {
      const chunk = batch.slice(i, i + CHUNK)
      const { error } = await supabase.from('activities').upsert(chunk, { onConflict: 'user_id,source,external_id' })
      if (error) throw new Error(`Saved ${done} of ${rows.length} rides, then the save failed. Sync again to finish`)
      done += chunk.length
    }
  }
  globalThis.localStorage?.setItem(routesDone, '1')
  return { saved: rows.length, summary: await stravaImportSummary(userId) }
}

// A Strava ride's notable segment efforts (CIQ-117): { status: 'ok' | 'old' | 'limited' | 'gone', efforts, … }.
// The server asks Strava once per ride and keeps the answer on the ride's Strava row.
export async function loadSegments(stravaId) {
  const r = await apiFetch(`/api/strava/segments/${encodeURIComponent(stravaId)}`)
  if (r.status === 404) return { status: 'none' } // not a saved Strava ride of this rider
  if (r.status === 409) return { status: 'disconnected' }
  if (!r.ok) throw new Error("Couldn't load Strava segments")
  return r.json()
}

// A ride done in CadenceIQ to the rider's Strava (CIQ-208): the FIT file goes to the server, which
// checks it's the rider's own ride and uploads it; Strava then reads it in the background, so this
// asks again every POLL_MS until there's an activity (or gives up after POLL_TRIES: it's still
// on its way, and the ride's Strava copy shows up with the next import).
// → { state: 'sent', activityId } | { state: 'processing' } | { state: 'failed', error } | { state: 'scope' }
const POLL_MS = 3000
const POLL_TRIES = 8

async function uploadAnswer(r) {
  const body = await r.json().catch(() => ({}))
  if (r.status === 403 && body.code === 'scope') return { state: 'scope' }
  if (!r.ok) return { state: 'failed', error: body.error || "Couldn't reach Strava" }
  return body
}

export async function sendRideToStrava(externalId, fitBytes, { wait = ms => new Promise(res => setTimeout(res, ms)) } = {}) {
  const id = encodeURIComponent(externalId)
  let answer = await uploadAnswer(await apiFetch(`/api/strava/upload/${id}`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: fitBytes,
  }))
  for (let i = 0; answer.state === 'processing' && i < POLL_TRIES; i++) {
    await wait(POLL_MS)
    answer = await uploadAnswer(await apiFetch(`/api/strava/upload/${id}?upload=${encodeURIComponent(answer.uploadId)}`))
  }
  return answer
}
