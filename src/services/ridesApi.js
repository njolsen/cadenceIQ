import { supabase } from './supabase'
import { toIsoDate } from '../lib/dates'
import { activityRow, rowToActivity, RIDE_SCREEN_COLUMNS, upsertBatches } from '../lib/activityRows'
import { mergeActivities } from '../lib/mergeActivities'
import { scoringWith } from '../lib/tss'
import { fetchActivities } from './activitiesApi'
import { addDays } from '../lib/pmc'
import { SUGGEST_DAYS } from '../lib/ftpEstimate'
import { apiFetch } from './apiFetch'

// Completed rides for the calendar, the Today strip and Analytics.
//
// Signed in: rides are read from the `activities` table. Strava fills it through
// services/stravaApi.js and the nightly job (Strava history); Zwift, Whoop and uploaded .fit rides
// only exist on the machine running the API, so syncLocalRides() saves them first
// (upsert on (user_id, source, external_id), so repeats are safe). Every ride is scored
// at the current FTP when read, and one ride recorded by several sources is merged
// into one with the same rules as the API (lib/mergeActivities.js).
//
// Local-only (no Supabase): rides come straight from GET /api/activities, as before.

const HISTORY_YEARS = 2
const OVERLAP_DAYS  = 3    // re-read a few days before the last sync: late Whoop scores, files added late
const CHUNK         = 500
const PAGE          = 1000 // Supabase returns at most 1000 rows per request
const syncKey = userId => `ciq_rides_synced_${userId}`

const inDb = userId => Boolean(supabase && userId)

async function saveRows(rows) {
  for (const group of upsertBatches(rows)) {
    for (let i = 0; i < group.length; i += CHUNK) {
      const { error } = await supabase.from('activities')
        .upsert(group.slice(i, i + CHUNK), { onConflict: 'user_id,source,external_id' })
      if (error) throw new Error("Couldn't save rides")
    }
  }
}

// The bike one ride was on (CIQ-118): rideIds = the merged ride's '<source>_<external_id>' ids
// (its own and merged_ids), bikeId = a bike's id, or null to go back to the default bike.
// Every copy gets it, so it holds whichever copy becomes the primary.
export async function setRideBike(userId, rideIds, bikeId) {
  if (!inDb(userId)) throw new Error('Choosing a bike needs sign-in')
  for (const id of rideIds) {
    const cut = id.indexOf('_')
    const { error } = await supabase.from('activities').update({ bike_id: bikeId })
      .eq('source', id.slice(0, cut)).eq('external_id', id.slice(cut + 1))
    if (error) throw new Error("Couldn't save the ride's bike")
  }
}

// The rides list changed outside the Athlete page's own loads (a history import, CIQ-148):
// the page and Analytics reload.
export const RIDES_CHANGED = 'ciq:rides-changed'
export const ridesChanged = () => window.dispatchEvent(new Event(RIDES_CHANGED))

// External ids of the rider's saved uploads (start time in ms), so an import skips them.
export async function loadUploadIds(userId) {
  const ids = new Set()
  if (!inDb(userId)) return ids
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('activities').select('external_id')
      .eq('user_id', userId).eq('source', 'upload').range(from, from + PAGE - 1)
    if (error) throw new Error("Couldn't check your saved rides")
    for (const r of data ?? []) ids.add(String(r.external_id))
    if ((data?.length ?? 0) < PAGE) return ids
  }
}

// Uploaded rides saved before routes (CIQ-247) or chart series (CIQ-248) were kept, so
// importing their files again can add them. → { route: Set, series: Set } of external ids.
export async function loadUploadIdsMissing(userId) {
  const missing = { route: new Set(), series: new Set() }
  if (!inDb(userId)) return missing
  for (const column of ['route', 'series']) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase.from('activities').select('external_id')
        .eq('user_id', userId).eq('source', 'upload').is(column, null).range(from, from + PAGE - 1)
      if (error) throw new Error("Couldn't check your saved rides")
      for (const r of data ?? []) missing[column].add(String(r.external_id))
      if ((data?.length ?? 0) < PAGE) break
    }
  }
  return missing
}

// Saves activities in the API shape (e.g. a just-uploaded .fit ride). No-op when local-only.
export async function saveRides(userId, activities) {
  if (!inDb(userId) || !activities.length) return
  await saveRows(activities.map(a => activityRow(userId, a)))
}

// Saves the API machine's Zwift, Whoop and uploaded rides since the last sync
// from this browser (the last 2 years the first time). Concurrent calls share one sync.
// Throws when the server can't be reached or the save fails.
let syncing = null
export function syncLocalRides(userId, ftp) {
  if (!syncing) {
    syncing = doSync(userId, ftp).finally(() => { syncing = null })
  }
  return syncing
}

async function doSync(userId, ftp) {
  const last = localStorage.getItem(syncKey(userId))
  const since = new Date(last ? `${last}T12:00:00` : Date.now())
  if (last) since.setDate(since.getDate() - OVERLAP_DAYS)
  else since.setFullYear(since.getFullYear() - HISTORY_YEARS)

  const today  = toIsoDate(new Date())
  const params = new URLSearchParams({ start: toIsoDate(since), end: today })
  if (ftp) params.set('ftp', ftp)
  const r = await apiFetch(`/api/activities/local?${params}`)
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  const { activities = [] } = await r.json()
  await saveRows(activities.map(a => activityRow(userId, a)))
  localStorage.setItem(syncKey(userId), today)
}

async function readRows(start, end) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('activities').select(RIDE_SCREEN_COLUMNS)
      .gte('date', start).lte('date', end)
      .order('start_time').order('id')
      .range(from, from + PAGE - 1)
    if (error) throw new Error("Couldn't load saved rides")
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

function byDate(activities) {
  const out = {}
  for (const a of activities) (out[a.date] ??= []).push(a)
  for (const list of Object.values(out)) list.sort((a, b) => b.moving_time_s - a.moving_time_s)
  return out
}

// → { byDate: { 'YYYY-MM-DD': [activity] }, ftp, status }
//   status 'ready': everything is in; 'saved': signed in but the API machine couldn't be
//   reached, so only rides already saved are shown (new Zwift / Whoop rides are missing).
// Throws when nothing can be loaded.
// scoring: the FTP or { ftp, thresholdHr } (rides without power from heart rate, CIQ-243).
export async function loadRides(userId, start, end, scoring) {
  const { ftp, thresholdHr } = scoringWith(scoring)
  if (!inDb(userId)) {
    const data = await fetchActivities(start, end, ftp, thresholdHr)
    return { byDate: data.byDate || {}, ftp: data.meta?.ftp ?? null, status: 'ready' }
  }
  const synced = await syncLocalRides(userId, ftp).then(() => true, () => false)
  const rows = await readRows(start, end)
  const rides = mergeActivities(rows.map(r => rowToActivity(r, { ftp, thresholdHr })))
  return { byDate: byDate(rides), ftp: ftp ?? null, status: synced ? 'ready' : 'saved' }
}

// The last 8 weeks of rides with power, for the FTP suggestion (CIQ-143): only what it needs.
// null in local-only mode (no saved rides to read).
export async function loadPowerRides(userId, today) {
  if (!inDb(userId)) return null
  const { data, error } = await supabase.from('activities')
    .select('id, source, name, sport, sport_type, date, moving_time_s, normalized_power, avg_power, best_efforts')
    .eq('user_id', userId)
    .gte('date', addDays(today, -(SUGGEST_DAYS - 1))).lte('date', today)
    .or('normalized_power.gt.0,avg_power.gt.0,best_efforts.not.is.null')
    .order('date', { ascending: false })
    .limit(PAGE)
  if (error) throw new Error("Couldn't load your rides")
  return data
}
