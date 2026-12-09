import { supabase } from './supabase'
import { toIsoDate } from '../lib/dates'
import { apiFetch } from './apiFetch'

// Whoop recovery, HRV, resting HR, sleep and strain saved per day: `recovery_days`
// (one row per user, date and source), or localStorage when the app runs local-only.
// The server builds the rows from Whoop (GET /api/whoop/days); this file saves and reads
// them, so past days keep their recovery even when Whoop is slow or down.
//
// App shape (what readiness reads, same names as the live /api/whoop/recovery):
//   { date, recovery, hrv, rhr, sleep, sleepEfficiency, sleepPerformance, strain, wakeTime: 'HH:MM' | null }

const LOCAL_KEY    = 'ciq_recovery'
const SOURCE       = 'whoop'
const BACKFILL_DAYS = 180
const OVERLAP_DAYS  = 3   // re-fetch the last few days: today's strain grows, late scores land
const COLUMNS = 'date, recovery_score, hrv_ms, resting_hr, sleep_hours, sleep_efficiency, sleep_performance, strain, wake_time'

const inDb = userId => Boolean(supabase && userId)

const shift = (iso, days) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? {} } catch { return {} }
}

// wake_time is a UTC instant; the timeline wants the local clock time it showed.
function wakeClock(iso) {
  if (!iso) return null
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function fromRow(r) {
  return {
    date:             r.date,
    recovery:         r.recovery_score,
    hrv:              r.hrv_ms,
    rhr:              r.resting_hr,
    sleep:            r.sleep_hours != null ? Number(r.sleep_hours) : null,
    sleepEfficiency:  r.sleep_efficiency,
    sleepPerformance: r.sleep_performance,
    strain:           r.strain != null ? Number(r.strain) : null,
    wakeTime:         wakeClock(r.wake_time),
  }
}

// The saved day for a date, or null when nothing was saved for it.
export async function loadRecoveryDay(userId, date) {
  if (!inDb(userId)) {
    const row = readLocal()[date]
    return row ? fromRow(row) : null
  }
  const { data, error } = await supabase.from('recovery_days').select(COLUMNS)
    .eq('source', SOURCE).eq('date', date).maybeSingle()
  if (error) throw new Error("Couldn't load saved recovery")
  return data ? fromRow(data) : null
}

// Saved days from start to end (inclusive) → { date: day }.
export async function loadRecoveryDays(userId, start, end) {
  if (!inDb(userId)) {
    return Object.fromEntries(Object.entries(readLocal()).filter(([d]) => d >= start && d <= end).map(([d, r]) => [d, fromRow(r)]))
  }
  const { data, error } = await supabase.from('recovery_days').select(COLUMNS)
    .eq('source', SOURCE).gte('date', start).lte('date', end)
  if (error) throw new Error("Couldn't load saved recovery")
  return Object.fromEntries(data.map(r => [r.date, fromRow(r)]))
}

async function newestSavedDate(userId) {
  if (!inDb(userId)) return Object.keys(readLocal()).sort().pop() ?? null
  const { data, error } = await supabase.from('recovery_days').select('date')
    .eq('source', SOURCE).order('date', { ascending: false }).limit(1)
  if (error) throw new Error("Couldn't read saved recovery")
  return data?.[0]?.date ?? null
}

const syncing = new Map() // userId → the sync in progress, so two callers share one

// Saves every scored Whoop day since the newest one already saved (the last 180 days
// the first time). Upserts, so running it again is safe. → number of days saved.
export function syncWhoopDays(userId) {
  const key = userId ?? 'local'
  if (!syncing.has(key)) syncing.set(key, runSync(userId).finally(() => syncing.delete(key)))
  return syncing.get(key)
}

async function runSync(userId) {
  const newest = await newestSavedDate(userId)
  const since = newest ? shift(newest, -OVERLAP_DAYS) : shift(toIsoDate(), -BACKFILL_DAYS)

  const r = await apiFetch(`/api/whoop/days?${new URLSearchParams({ since })}`)
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body.error || "Can't reach the CadenceIQ server")
  const days = body.days ?? []

  if (!inDb(userId)) {
    const all = readLocal()
    for (const d of days) all[d.date] = d
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all))
    return days.length
  }
  if (!days.length) return 0
  const { error } = await supabase.from('recovery_days')
    .upsert(days.map(d => ({ ...d, user_id: userId, source: SOURCE })), { onConflict: 'user_id,date,source' })
  if (error) throw new Error("Couldn't save Whoop days")
  return days.length
}
