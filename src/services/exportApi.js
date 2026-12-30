import { strToU8, zipSync } from 'fflate'
import { supabase } from './supabase'
import { toCsv } from '../lib/csv'
import { todayIso } from '../lib/dates'
import { exportRow } from '../lib/garmin'

// Download my data (CIQ-35): everything CadenceIQ keeps about the signed-in rider, read in the
// browser with their own session (row-level security limits it to their rows; the filter on
// user_id also keeps an admin's export to their own feedback; a follow is the rider's from
// either side), as one .zip:
//   data.json        every table, as stored
//   csv/<table>.csv  the same rows, one spreadsheet per table
//   files/<bucket>/  bike photos, fit reports, feedback screenshots, ride recordings and lab reports
// Left out: app tokens and calendar links (never readable from the browser) and admin rights.

const PAGE = 1000

// table → the columns that page through it in a stable order; `own` is the column that holds
// the rider's id.
export const EXPORT_TABLES = [
  { table: 'profiles', own: 'id', order: ['id'] },
  { table: 'seasons', order: ['id'] },
  { table: 'races', order: ['id'] },
  { table: 'training_plans', order: ['id'] },
  { table: 'workouts', order: ['id'] },
  { table: 'schedule_days', order: ['date'] },
  { table: 'activities', order: ['id'] },
  { table: 'recovery_days', order: ['date', 'source'] },
  { table: 'daily_metrics', order: ['date'] },
  { table: 'bikes', order: ['id'] },
  { table: 'components', order: ['id'] },
  { table: 'bike_fits', order: ['id'] },
  { table: 'bike_builds', order: ['id'] },
  { table: 'upgrade_tests', order: ['id'] },  // CIQ-195
  { table: 'lab_tests', order: ['id'] },  // CIQ-215
  { table: 'parts', order: ['id'] },
  { table: 'feedback', order: ['id'] },
  { table: 'sync_runs', order: ['id'] },
  { table: 'entitlements', order: ['id'] },
  { table: 'coach_usage', order: ['id'] },
  { table: 'coach_messages', order: ['id'] },
  { table: 'coach_memory', order: ['id'] },
  { table: 'coach_feedback', order: ['id'] },
  { table: 'coach_reviews', order: ['id'] },
  { table: 'coach_batch_items', order: ['id'] },
  // The link itself is a secret only the server reads (CIQ-81): its name and host are exported.
  { table: 'calendar_feeds', columns: 'id, user_id, name, host, created_at', order: ['id'] },
  // Social (CIQ-55): groups the rider owns, their memberships, events they posted, their answers.
  { table: 'groups', order: ['id'] },
  { table: 'group_members', order: ['group_id'] },
  // Invitations to groups, sent and received (CIQ-316).
  { table: 'group_invites', either: ['user_id', 'invited_by'], order: ['group_id', 'user_id'] },
  { table: 'group_events', order: ['id'] },
  { table: 'group_event_rsvps', order: ['event_id'] },
  // Group rides (CIQ-251): routes and segments the rider added, and the scoring picks.
  { table: 'group_routes', order: ['id'] },
  { table: 'group_segments', order: ['id'] },
  { table: 'group_event_segments', order: ['event_id', 'segment_id'] },
  { table: 'group_ride_times', order: ['event_id', 'segment_id'] },
  { table: 'group_ride_removed_times', order: ['event_id', 'segment_id'] },
  // The feed's reactions the rider gave (CIQ-194).
  { table: 'group_feed_reactions', order: ['group_id', 'item_key'] },
  // Who follows whom (CIQ-317), both ways, riders the rider blocked and their link's code; the
  // friendships from before stay until they're removed.
  { table: 'follows', either: ['follower_id', 'followee_id'], order: ['follower_id', 'followee_id'] },
  { table: 'friendships', either: ['user_id', 'friend_id'], order: ['user_id', 'friend_id'] },
  { table: 'rider_blocks', order: ['blocked_id'] },
  { table: 'friend_codes', order: ['user_id'] },
  // The ride feed (CIQ-125): sharing choices, the kudos and comments the rider wrote.
  { table: 'ride_sharing', order: ['user_id'] },
  { table: 'ride_kudos', order: ['activity_id'] },
  { table: 'ride_comments', order: ['id'] },
  { table: 'deals', order: ['id'] },
  { table: 'deal_reports', order: ['id'] },
  { table: 'deal_questions', order: ['id'] },
]
const BUCKETS = ['bike-photos', 'fit-reports', 'feedback', 'ride-samples', 'lab-reports', 'deal-photos']

async function readTable(userId, { table, own = 'user_id', either, columns = '*', order }) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(columns)
    q = either ? q.or(either.map(c => `${c}.eq.${userId}`).join(',')) : q.eq(own, userId)
    for (const col of order) q = q.order(col)
    const { data, error } = await q.range(from, from + PAGE - 1)
    if (error) throw new Error(`Couldn't read your ${table.replace(/_/g, ' ')}`)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

// Every file under '<user id>/' in a bucket (folders are listed one level at a time).
async function listFiles(bucket, prefix) {
  const paths = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 100, offset })
    if (error) throw new Error("Couldn't list your files")
    for (const item of data) {
      const path = `${prefix}/${item.name}`
      if (item.id) paths.push(path)
      else paths.push(...await listFiles(bucket, path))
    }
    if (data.length < 100) return paths
  }
}

const README = date => `CadenceIQ export, ${date}

data.json        everything CadenceIQ keeps about you, one key per table, as stored
csv/             the same rows as spreadsheets, one per table (lists and settings as JSON)
files/           your bike photos, bike-fit reports and feedback screenshots

Rides from Garmin carry an attribution column naming the Garmin device that recorded them.
Units are metric (metres, kilograms, seconds). Times are UTC unless a column is a local date.
Not included: the keys for your connected apps (Strava, Whoop, Google), which are encrypted
and never leave the server.
`

// tables: { name: rows }, files: { 'bucket/path': Uint8Array } → the zip's entries.
export function exportEntries(tables, files, date) {
  const root = `cadenceiq-export-${date}`
  const entries = {
    [`${root}/README.txt`]: strToU8(README(date)),
    [`${root}/data.json`]: strToU8(JSON.stringify(tables, null, 2)),
  }
  for (const [name, rows] of Object.entries(tables)) {
    if (rows.length) entries[`${root}/csv/${name}.csv`] = strToU8(toCsv(rows))
  }
  for (const [path, bytes] of Object.entries(files)) entries[`${root}/files/${path}`] = [bytes, { level: 0 }]
  return entries
}

// Reads everything, zips it and starts the download. onProgress(done, total) as it goes.
export async function exportMyData(userId, onProgress = () => {}) {
  if (!supabase || !userId) throw new Error('Sign in to download your data')
  const total = EXPORT_TABLES.length + BUCKETS.length
  let done = 0
  const tables = {}
  for (const t of EXPORT_TABLES) {
    const rows = await readTable(userId, t)
    // Garmin's brand rules (CIQ-114): a Garmin ride keeps 'Garmin <device>' beside it.
    tables[t.table] = t.table === 'activities' ? rows.map(exportRow) : rows
    onProgress(++done, total)
  }
  const files = {}
  for (const bucket of BUCKETS) {
    for (const path of await listFiles(bucket, userId)) {
      const { data, error } = await supabase.storage.from(bucket).download(path)
      if (error) throw new Error("Couldn't download one of your files")
      files[`${bucket}/${path.slice(userId.length + 1)}`] = new Uint8Array(await data.arrayBuffer())
    }
    onProgress(++done, total)
  }
  const date = todayIso()
  const zip = zipSync(exportEntries(tables, files, date))
  const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `cadenceiq-export-${date}.zip` })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return { rows: Object.values(tables).reduce((n, r) => n + r.length, 0), files: Object.keys(files).length }
}
