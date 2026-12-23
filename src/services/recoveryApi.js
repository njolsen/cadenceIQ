import { supabase } from './supabase'
import { toIsoDate } from '../lib/dates'
import { apiFetch } from './apiFetch'
import { healthDays } from '../lib/healthDays'
import { withEstimates, BASELINE_DAYS } from '../lib/recoveryEstimate'
import { syncOuraDaysNow } from './ouraApi'

// Wearable days (Whoop; Apple Watch since CIQ-168; Oura since CIQ-170): recovery, HRV, resting HR, sleep, strain saved per day: `recovery_days`
// (one row per user, date and source), or localStorage when the app runs local-only.
// The server builds the rows from Whoop (GET /api/whoop/days); this file saves and reads
// them, so past days keep their recovery even when Whoop is slow or down.
//
// App shape (what readiness reads, same names as the live /api/whoop/recovery):
//   { date, source, recovery, hrv, rhr, sleep, sleepEfficiency, sleepPerformance, strain, calories,
//     wakeTime: 'HH:MM' | null }
// Analytics → Health reads every source with loadHealthDays() (CIQ-131).
// A day without the wearable's own recovery score (Apple Watch) gets one worked out from its
// HRV, resting HR and sleep against the 30 days before (lib/recoveryEstimate.js, CIQ-169):
// recovery is then that, with recoveryEstimated: true. So every read here loads those 30 days too.

const LOCAL_KEY    = 'ciq_recovery'
const SOURCE       = 'whoop'
const BACKFILL_DAYS = 180
const OVERLAP_DAYS  = 3   // re-fetch the last few days: today's strain grows, late scores land
// The wearables readiness reads (CIQ-168): one per date, the rider's pick first, else this order.
// A Garmin watch's days (CIQ-177) are saved by the server from Garmin's pushes.
const WEARABLE_SOURCES = ['whoop', 'oura', 'apple', 'garmin']
const COLUMNS = 'date, source, recovery_score, hrv_ms, resting_hr, sleep_hours, sleep_efficiency, sleep_performance, strain, calories, wake_time'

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
    source:           r.source ?? SOURCE,
    recovery:         r.recovery_score,
    hrv:              r.hrv_ms,
    rhr:              r.resting_hr,
    sleep:            r.sleep_hours != null ? Number(r.sleep_hours) : null,
    sleepEfficiency:  r.sleep_efficiency,
    sleepPerformance: r.sleep_performance,
    strain:           r.strain != null ? Number(r.strain) : null,
    calories:         r.calories ?? null,
    wakeTime:         wakeClock(r.wake_time),
  }
}

// The saved wearable day for a date (Whoop or Apple Watch, one source: `preferred` first), or
// null when nothing was saved for it.
export async function loadRecoveryDay(userId, date, preferred = null) {
  if (!inDb(userId)) {
    const row = readLocal()[date]
    return row ? fromRow(row) : null
  }
  const { data, error } = await supabase.from('recovery_days').select(COLUMNS)
    .in('source', WEARABLE_SOURCES).eq('date', date)
  if (error) throw new Error("Couldn't load saved recovery")
  const day = healthDays(data.map(fromRow), preferred)[0] ?? null
  if (!day || day.recovery != null) return day
  const { data: before, error: e2 } = await supabase.from('recovery_days').select(COLUMNS)
    .eq('source', day.source).gte('date', shift(date, -BASELINE_DAYS)).lt('date', date)
  if (e2) return day   // the score is a bonus: the day still counts without it
  return withEstimates([...before.map(fromRow), day]).at(-1)
}

// Saved wearable days from start to end (inclusive) → { date: day }, one source per date.
export async function loadRecoveryDays(userId, start, end, preferred = null) {
  if (!inDb(userId)) {
    return Object.fromEntries(Object.entries(readLocal()).filter(([d]) => d >= start && d <= end).map(([d, r]) => [d, fromRow(r)]))
  }
  const { data, error } = await supabase.from('recovery_days').select(COLUMNS)
    .in('source', WEARABLE_SOURCES).gte('date', shift(start, -BASELINE_DAYS)).lte('date', end)
  if (error) throw new Error("Couldn't load saved recovery")
  const days = withEstimates(data.map(fromRow)).filter(d => d.date >= start)
  return Object.fromEntries(healthDays(days, preferred).map(d => [d.date, d]))
}

// Every source's saved days from start to end (Analytics → Health, CIQ-131) → [day], oldest
// first; lib/healthDays.js picks one source per date.
export async function loadHealthDays(userId, start, end) {
  if (!inDb(userId)) return Object.values(await loadRecoveryDays(userId, start, end))
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('recovery_days').select(COLUMNS)
      .gte('date', shift(start, -BASELINE_DAYS)).lte('date', end).order('date').order('source').range(from, from + 999)
    if (error) throw new Error("Couldn't load your saved health data")
    rows.push(...data)
    if (data.length < 1000) return withEstimates(rows.map(fromRow)).filter(d => d.date >= start)
  }
}

// Days saved before calories were kept (CIQ-131) have none: until one has, sync re-reads the
// whole backfill once instead of only the last few days.
async function hasCalories(userId) {
  if (!inDb(userId)) return true
  const { data, error } = await supabase.from('recovery_days').select('date')
    .eq('source', SOURCE).not('calories', 'is', null).limit(1)
  if (error) throw new Error("Couldn't read saved recovery")
  return data.length > 0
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

// The wearable syncs running now (Whoop, Oura), if any (resolves either way), so Health can read after them.
export function wearableSyncDone(userId) {
  const key = userId ?? 'local'
  return Promise.all([syncing.get(key), syncing.get(`oura:${key}`)].map(p => (p ?? Promise.resolve()).catch(() => {})))
}

// Oura (CIQ-170): the server reads Oura and saves the days itself; concurrent calls share one.
export function syncOuraDays(userId) {
  const key = `oura:${userId ?? 'local'}`
  if (!syncing.has(key)) syncing.set(key, syncOuraDaysNow().finally(() => syncing.delete(key)))
  return syncing.get(key)
}

async function runSync(userId) {
  const newest = await newestSavedDate(userId)
  const since = newest && await hasCalories(userId) ? shift(newest, -OVERLAP_DAYS) : shift(toIsoDate(), -BACKFILL_DAYS)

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
