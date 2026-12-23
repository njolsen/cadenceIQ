'use strict'

// Garmin watch health (CIQ-177): a Garmin watch as the rider's wearable, like Whoop or Oura.
// Garmin pushes each day's health summaries to /api/garmin/push/<key>/<kind> (garminPush.cjs):
//
//   dailies  → resting heart rate and the day's calories (active + resting)
//   sleeps   → hours asleep, sleep efficiency, Garmin's sleep score
//   hrv      → last night's average HRV
//
// Each push fills only its own columns of the rider's recovery_days row for that date
// (source 'garmin'), so the three arrive in any order and never blank each other. Garmin gives
// no recovery score here, so it's worked out by CadenceIQ from HRV, resting HR and sleep
// against the rider's own last 30 days (lib/recoveryEstimate.js, as for Apple Watch).
// Only a rider who shares health data with us (Garmin's HEALTH_EXPORT permission) is saved.
// Garmin health data is never sent to the AI coach (Garmin's app terms, as for its rides).
// Nothing raw is kept: only the numbers below.

const KIND_FIELDS = { dailies: 'dailies', sleeps: 'sleeps', hrv: 'hrv' }
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_AHEAD_DAYS = 1      // the rider's date can be a day ahead of the server's (UTC)
const MAX_BACK_DAYS  = 60     // older pushes (a backfill) are still taken, up to this far back
const MIN_SLEEP_S    = 60 * 60 // under an hour isn't a night's sleep (a nap)

const num = v => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)
const within = (v, lo, hi) => (v != null && v >= lo && v <= hi ? v : null)

function dayOf(item, today) {
  const date = typeof item?.calendarDate === 'string' && ISO_DATE.test(item.calendarDate) ? item.calendarDate : null
  if (!date) return null
  const t = Date.parse(`${date}T00:00:00Z`)
  const now = Date.parse(`${today.toISOString().slice(0, 10)}T00:00:00Z`)
  if (!Number.isFinite(t) || t > now + MAX_AHEAD_DAYS * 864e5 || t < now - MAX_BACK_DAYS * 864e5) return null
  return date
}

// One pushed summary → the columns it sets ({ date, ...columns }), or null when it has none.
function healthColumns(kind, item, today = new Date()) {
  const date = dayOf(item, today)
  if (!date) return null
  let cols = {}
  if (kind === 'dailies') {
    const active = num(item.activeKilocalories)
    const resting = num(item.bmrKilocalories)
    const calories = active != null || resting != null ? Math.round((active ?? 0) + (resting ?? 0)) : null
    cols = {
      resting_hr: within(Math.round(num(item.restingHeartRateInBeatsPerMinute)), 25, 120),
      calories:   within(calories, 0, 20000),
    }
  } else if (kind === 'sleeps') {
    const asleep = num(item.durationInSeconds)
    if (asleep == null || asleep < MIN_SLEEP_S) return null
    const awake = Math.max(0, num(item.awakeDurationInSeconds) ?? 0)
    const score = num(item.overallSleepScore?.value ?? item.overallSleepScore)
    cols = {
      sleep_hours:       within(Math.round((asleep / 3600) * 100) / 100, 0, 24),
      sleep_efficiency:  within(Math.round((asleep / (asleep + awake)) * 100), 0, 100),
      sleep_performance: within(score != null ? Math.round(score) : null, 0, 100),
    }
  } else if (kind === 'hrv') {
    cols = { hrv_ms: within(Math.round(num(item.lastNightAvg)), 5, 300) }
  } else {
    return null
  }
  const set = Object.fromEntries(Object.entries(cols).filter(([, v]) => v != null && Number.isFinite(v)))
  return Object.keys(set).length ? { date, ...set } : null
}

// A push's items → one row per date (the columns from every item for it; a later item wins).
function healthRows(kind, items, today = new Date()) {
  const byDate = new Map()
  for (const item of items ?? []) {
    const cols = healthColumns(kind, item, today)
    if (cols) byDate.set(cols.date, { ...(byDate.get(cols.date) ?? {}), ...cols })
  }
  return [...byDate.values()]
}

const canExportHealth = session => (session?.profile?.permissions ?? []).includes('HEALTH_EXPORT')

// Is the Health API turned on for our Garmin app? The owner sets GARMIN_HEALTH=on once Garmin's
// developer portal has the health summaries enabled and their push URLs entered.
const healthOn = () => /^(on|true|1)$/i.test(process.env.GARMIN_HEALTH ?? '')

// Saves one push's rows for a rider. Rows with different columns are upserted apart, so a
// row never sends a column it doesn't have (a missing one would be set to null).
async function saveHealthDays(db, userId, kind, items, { now = new Date() } = {}) {
  const rows = healthRows(kind, items, now)
  const groups = new Map()
  for (const r of rows) {
    const key = Object.keys(r).sort().join(',')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ ...r, user_id: userId, source: 'garmin', updated_at: now.toISOString() })
  }
  for (const batch of groups.values()) {
    const { error } = await db.from('recovery_days').upsert(batch, { onConflict: 'user_id,date,source' })
    if (error) throw new Error('Could not save the Garmin health days')
  }
  return rows.length
}

module.exports = { KIND_FIELDS, healthColumns, healthRows, saveHealthDays, canExportHealth, healthOn, MAX_BACK_DAYS }
