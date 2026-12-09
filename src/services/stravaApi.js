import { supabase } from './supabase'
import { toIsoDate } from '../lib/dates'

// Strava connect (OAuth runs on the Express server, which keeps the tokens) and the
// history import into the `activities` table. The server fetches and scores the rides;
// this file saves them for the signed-in user, so row-level security applies.
// Re-importing is safe: rows are upserted on (user_id, source, external_id).

const HISTORY_YEARS = 2
const OVERLAP_DAYS  = 2   // re-fetch a little before the newest saved ride, to catch late uploads and edits
const CHUNK         = 500

export async function getStravaStatus() {
  const r = await fetch('/api/strava/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Leaves the app for Strava's consent page; the server's callback comes back to
// /athlete?strava=connected (or ?strava_error=…).
export function connectStrava() {
  window.location.href = '/auth/strava/login'
}

export async function disconnectStrava() {
  const r = await fetch('/api/strava/disconnect', { method: 'POST' })
  if (!r.ok) throw new Error('Could not disconnect Strava')
}

const nullIfZero = v => (v ? v : null)

function toRow(userId, a) {
  return {
    user_id:          userId,
    source:           'strava',
    external_id:      a.external_id,
    name:             a.name,
    sport:            a.sport,
    sport_type:       a.sport_type,
    start_time:       a.start_time,
    date:             a.date,
    moving_time_s:    a.moving_time_s,
    elapsed_time_s:   a.elapsed_time_s,
    distance_m:       a.distance_m ? Math.round(a.distance_m * 10) / 10 : null,
    elevation_gain_m: a.elevation_m ? Math.round(a.elevation_m * 10) / 10 : null,
    calories:         nullIfZero(a.calories),
    avg_cadence:      nullIfZero(a.cadence),
    avg_hr:           nullIfZero(a.heart_rate),
    max_hr:           nullIfZero(a.max_hr),
    avg_power:        nullIfZero(a.avg_power),
    normalized_power: nullIfZero(a.normalized_power),
    intensity_factor: a.intensity_factor ?? null,
    tss:              a.est_tss ?? null,
    tss_estimated:    a.tss_estimated,
    gear_external_id: a.gear_id,
  }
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

  let since
  if (before.newest) {
    since = new Date(before.newest)
    since.setDate(since.getDate() - OVERLAP_DAYS)
  } else {
    since = new Date()
    since.setFullYear(since.getFullYear() - HISTORY_YEARS)
  }

  const params = new URLSearchParams({ since: toIsoDate(since) })
  if (ftp) params.set('ftp', ftp)
  const r = await fetch(`/api/strava/history?${params}`)
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body.error || "Can't reach the CadenceIQ server")

  const rows = (body.activities ?? []).map(a => toRow(userId, a))
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from('activities')
      .upsert(rows.slice(i, i + CHUNK), { onConflict: 'user_id,source,external_id' })
    if (error) throw new Error(`Saved ${i} of ${rows.length} rides, then the save failed. Sync again to finish`)
  }
  return { saved: rows.length, summary: await stravaImportSummary(userId) }
}
