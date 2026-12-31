'use strict'

// Nightly sync (CIQ-14): for every rider with Whoop, Oura or Strava tokens in integration_tokens,
// fetch what's new since the last successful run and save it (Strava → activities,
// Whoop and Oura → recovery_days). Each provider run is logged to sync_runs. Then (CIQ-15) every
// rider's fitness / fatigue / form is recomputed from their saved rides into daily_metrics,
// with the same code the app uses (src/lib/pmc.js).
//
// Alerts (CIQ-33): the run turns red, and GitHub emails the owner, when a connection's sync
// has failed ALERT_NIGHTS runs in a row (src/lib/syncHealth.js), or when something the job
// itself needs failed (writing sync_runs, the metrics, reading the tables). A single failed
// night is a warning only: providers have bad nights, and the next run catches up from the
// last good one. The owner sees the same in Settings → Beta testers; riders on their
// Connections row.
//
//   node server/jobs/sync.cjs
// Needs SUPABASE_URL, SUPABASE_SECRET_KEY and the Whoop / Oura / Strava client id + secret;
// ANTHROPIC_API_KEY (optional) for the weekly reviews written overnight (CIQ-154);
// RESEND_API_KEY (optional) for the weekly parts email (CIQ-91).
//
// The repo is public and so are Actions logs: log providers and outcomes only, never
// user ids, names, counts of personal data, tokens or upstream bodies.

require('dotenv').config({ quiet: true })
const strava = require('../strava.cjs')
const whoop  = require('../whoop.cjs')
const oura   = require('../oura.cjs')
const wahoo  = require('../wahoo.cjs')
const { getAdmin } = require('../supabaseAdmin.cjs')
const { asRider } = require('../riderState.cjs')
const { runReviewBatches } = require('../reviewBatch.cjs')
const { runPartsDigest } = require('../partsDigest.cjs')

const HISTORY_DAYS = 21                      // sync_runs read back for the failure streaks
const OVERLAP_DAYS = 3                       // re-fetch a few days: late uploads, edits, today's strain
const BACKFILL     = { strava: 730, whoop: 180, oura: 180, wahoo: wahoo.WAHOO.BACKFILL_DAYS } // days, when nothing has been synced yet
const CHUNK        = 500

const DAY_MS = 86400000
const isoDay = ms => new Date(ms).toISOString().slice(0, 10)

// First date to fetch: a few days before the last successful run, else before the newest
// saved row, else the backfill window.
async function sinceFor(db, userId, provider) {
  const { data: runs, error } = await db.from('sync_runs').select('started_at')
    .eq('user_id', userId).eq('provider', provider).eq('status', 'ok')
    .order('started_at', { ascending: false }).limit(1)
  if (error) throw new Error('Could not read sync_runs')
  let from = runs[0] ? new Date(runs[0].started_at).getTime() : null

  if (from == null) {
    const newest = RIDE_PROVIDERS.includes(provider)
      ? await db.from('activities').select('start_time').eq('user_id', userId).eq('source', provider).order('start_time', { ascending: false }).limit(1)
      : await db.from('recovery_days').select('date').eq('user_id', userId).eq('source', provider).order('date', { ascending: false }).limit(1)
    if (newest.error) throw new Error('Could not read saved data')
    const row = newest.data[0]
    if (row) from = new Date(row.start_time ?? `${row.date}T12:00:00Z`).getTime()
  }
  return from == null
    ? isoDay(Date.now() - BACKFILL[provider] * DAY_MS)
    : isoDay(from - OVERLAP_DAYS * DAY_MS)
}

async function upsertChunks(db, table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + CHUNK), { onConflict })
    if (error) throw new Error(`Could not save to ${table}`)
  }
}

async function syncStrava(db, userId, since) {
  const { data: profile } = await db.from('profiles').select('ftp').eq('id', userId).maybeSingle()
  const { stravaActivityRow, upsertBatches } = await import('../../src/lib/activityRows.js')
  let history
  try {
    history = await asRider(userId, () => strava.getStravaHistory(since, profile?.ftp ?? null))
  } catch (err) {
    if (err.revoked) await forgetStrava(db, userId)
    throw err
  }
  const rows = history.map(a => stravaActivityRow(userId, a))
  // Rows with and without a route apart, so one never blanks the other (lib/activityRows.js).
  for (const batch of upsertBatches(rows)) await upsertChunks(db, 'activities', batch, 'user_id,source,external_id')
  return rows.length
}

async function syncWhoop(db, userId, since) {
  const rows = (await asRider(userId, () => whoop.getWhoopDays(since))).map(d => ({ ...d, user_id: userId, source: 'whoop' }))
  await upsertChunks(db, 'recovery_days', rows, 'user_id,date,source')
  return rows.length
}

// The rider revoked CadenceIQ at Strava (CIQ-40): Strava's terms say its data goes too, so
// delete their Strava rides and the dead tokens. They reconnect from Settings to bring it back.
async function forgetStrava(db, userId) {
  await strava.forgetStravaRider(db, userId)
  throw new Error('Strava access was revoked by the rider; their Strava rides were deleted')
}

// Oura (CIQ-170): readiness, sleep and calories → recovery_days, source 'oura'.
const syncOura = (db, userId, since) => asRider(userId, () => oura.saveOuraDays(db, userId, since))

// Wahoo (CIQ-149): rides → activities, source 'wahoo' (its webhook brings most as they're
// uploaded; this catches any it missed). Revoked at Wahoo → its rides and tokens go.
async function syncWahoo(db, userId, since) {
  try {
    return await asRider(userId, () => wahoo.saveWahooRides(db, userId, since))
  } catch (err) {
    if (err.revoked) {
      await wahoo.forgetWahooRider(db, userId)
      throw new Error('Wahoo access was revoked by the rider; their Wahoo rides were deleted')
    }
    throw err
  }
}

const SYNC = { strava: syncStrava, whoop: syncWhoop, oura: syncOura, wahoo: syncWahoo }
const RIDE_PROVIDERS = ['strava', 'wahoo'] // their last saved row is a ride, not a day

const PAGE = 1000

async function readAll(query) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1)
    if (error) throw new Error('Could not read saved data')
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

// One rider's daily_metrics, recomputed from every saved ride in the window and scored at the
// profile's FTP (rides without power from heart rate at its threshold heart rate, CIQ-243).
// `end` is today's date. → number of days stored.
async function refreshMetrics(db, userId, ftp, end, thresholdHr = null) {
  const { ACTIVITY_COLUMNS } = await import('../../src/lib/activityRows.js')
  const { pmcFromRows, historyStart } = await import('../../src/lib/pmc.js')
  const start = historyStart(end)
  const rows = await readAll(() => db.from('activities').select(ACTIVITY_COLUMNS)
    .eq('user_id', userId).gte('date', start).lte('date', end).order('start_time').order('id'))
  const series = pmcFromRows(rows, { ftp, thresholdHr }, end)
  const computedAt = new Date().toISOString()
  await upsertChunks(db, 'daily_metrics',
    series.map(p => ({ ...p, user_id: userId, ftp, computed_at: computedAt })), 'user_id,date')
  const del = db.from('daily_metrics').delete().eq('user_id', userId)
  const { error } = await (series.length ? del.lt('date', series[0].date) : del)
  if (error) throw new Error('Could not clear old daily_metrics')
  return series.length
}

async function refreshAllMetrics(db, end) {
  const { data: profiles, error } = await db.from('profiles').select('id, ftp, threshold_hr')
  if (error) throw new Error('Could not read profiles')
  let failures = 0
  for (const p of profiles) {
    try {
      await refreshMetrics(db, p.id, p.ftp ?? null, end, p.threshold_hr ?? null)
    } catch (err) {
      failures++
      console.error(`metrics: failed: ${String(err.message).slice(0, 200)}`)
    }
  }
  if (!failures) console.log('metrics: ok')
  return failures
}

// The connections whose sync has failed ALERT_NIGHTS+ runs in a row, counted per provider
// (no rider ids: Actions logs are public). connections: the integration_tokens rows synced.
async function failingConnections(db, connections, now = Date.now()) {
  const { failStreaks, alerting } = await import('../../src/lib/syncHealth.js')
  const { data: runs, error } = await db.from('sync_runs').select('user_id, provider, status, started_at')
    .gte('started_at', new Date(now - HISTORY_DAYS * DAY_MS).toISOString())
  if (error) throw new Error('Could not read sync_runs')
  const live = new Set(connections.map(c => `${c.user_id}|${c.provider}`))
  const byProvider = {}
  for (const s of alerting(failStreaks(runs)).filter(s => live.has(`${s.userId}|${s.provider}`))) {
    const p = (byProvider[s.provider] ??= { connections: 0, nights: 0 })
    p.connections++
    p.nights = Math.max(p.nights, s.nights)
  }
  return byProvider
}

// Weekly reviews overnight (CIQ-154): collect finished batches, and on Mondays send the next.
// Off without ANTHROPIC_API_KEY or with the coach switched off; logs outcomes only.
async function reviewBatches(db, run = runReviewBatches) {
  try {
    const r = await run({ db })
    if (r.off) return 0
    console.log(`reviews: ok${r.collected ? ', collected' : ''}${r.submitted ? ', sent' : ''}${r.waiting ? ', waiting' : ''}`)
    return 0
  } catch (err) {
    console.error(`reviews: failed: ${String(err.message).slice(0, 200)}`)
    return 1
  }
}

// The weekly parts email (CIQ-91): off without RESEND_API_KEY. A failed email is a warning (the
// next night tries again); not being able to read the setting at all fails the run.
async function partsDigest(db, run = runPartsDigest) {
  try {
    const r = await run({ db })
    if (r.off) return 0
    console.log(`parts email: ok${r.sent ? ', sent' : ''}${r.failed ? ', some failed' : ''}`)
    return 0
  } catch (err) {
    console.error(`parts email: failed: ${String(err.message).slice(0, 200)}`)
    return 1
  }
}

async function main() {
  const db = getAdmin()
  if (!db) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are required')

  // Only providers with something to sync (Google Calendar is read live by the app, CIQ-20).
  const { data: connections, error } = await db.from('integration_tokens').select('user_id, provider').in('provider', Object.keys(SYNC))
  if (error) throw new Error('Could not read integration_tokens')
  if (!connections.length) console.log('No Whoop, Oura, Wahoo or Strava connections to sync.')

  let failures = 0 // what the job itself needs; a provider's failed night is in sync_runs
  for (const { user_id: userId, provider } of connections) {
    const run = { user_id: userId, provider, started_at: new Date().toISOString() }
    try {
      run.since = await sinceFor(db, userId, provider)
      run.saved = await SYNC[provider](db, userId, run.since)
      run.status = 'ok'
      console.log(`${provider}: ok`)
    } catch (err) {
      run.status = 'error'
      run.error = String(err.message).slice(0, 200)
      console.error(`${provider}: failed: ${run.error}`)
    }
    run.finished_at = new Date().toISOString()
    const { error: logError } = await db.from('sync_runs').insert(run)
    if (logError) { failures++; console.error(`${provider}: could not write sync_runs`) }
  }
  // After the syncs, so today's new rides count. The job runs mid-morning in the Americas
  // (12:23 UTC), when the UTC date is the riders' local date.
  failures += await refreshAllMetrics(db, isoDay(Date.now()))
  failures += await reviewBatches(db)
  failures += await partsDigest(db)

  const failing = await failingConnections(db, connections)
  for (const [provider, f] of Object.entries(failing)) {
    console.error(`::error::${provider}: ${f.connections} connection${f.connections === 1 ? '' : 's'} failing ${f.nights} runs in a row (Settings → Beta testers shows whose)`)
  }
  return { failures, alerts: Object.keys(failing).length }
}

if (require.main === module) {
  main()
    .then(({ failures, alerts }) => { process.exitCode = failures || alerts ? 1 : 0 })
    .catch(err => { console.error(`Sync failed: ${err.message}`); process.exitCode = 1 })
}

module.exports = { main, sinceFor, refreshMetrics, failingConnections, forgetStrava, reviewBatches, partsDigest }
