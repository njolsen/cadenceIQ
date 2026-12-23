// Every app CadenceIQ connects to or will (CIQ-94), defined once: the first-sign-in Connect your
// apps step, Settings → Connections, the Getting started checklist and the landing page's
// "Connects to" (CIQ-41) all read this list. Ride sources come first, device first (CIQ-116):
// rides straight from where they're recorded; Strava adds extras and history; an export file brings history too (CIQ-148). One source of truth
// per kind of data (CIQ-120, lib/mergeActivities.js): outdoor rides from the device, indoor rides
// from the indoor platform (Zwift, MyWhoosh, Rouvy), health (recovery, sleep, calories, strain) from the wearable.
//
// kind: 'oauth'  connect through the provider's login (status from /api/<key>/status)
//       'local'  read from the computer that runs the API (Zwift's folder)
//       'upload' always there: a file the rider uploads
//       account  { label, url }: a link to the rider's own account there (Wahoo's API Agreement, CIQ-255)
//       'linked' comes through another source's connection (link = its key), no login of its own:
//                a Garmin watch's health through Garmin Connect (CIQ-177); health = the
//                recovery_days source (and profiles.health_source) it brings, when not its key
//       'synced' no API of its own: its rides come through another source (via says which), and
//                CadenceIQ recognises them (lib/indoorPlatforms.js, CIQ-172)
//       'soon'   not available yet; story = the backlog story that brings it
// bucket: what the source is the record for (CIQ-166, the owner's rule): 'bike' bike computers
//        (outdoor rides), 'indoor' indoor platforms (indoor rides), 'wearable' wearables (health:
//        recovery, HRV, sleep, calories; one counts, healthSource()), 'calendar' calendars (CIQ-127:
//        listed with the calendars added by link and merged into one schedule), 'extra' extras.
// short: a few words for the landing page; note: more about it (Settings); leaving: what Disconnect does, shown before it's confirmed.
import { WAHOO_ACCOUNT_URL } from './wahoo.js'
import { streakAlert } from './syncHealth'

export const SOURCES = [
  { key: 'garmin', bucket: 'bike', short: 'Rides direct from your Garmin', name: 'Garmin Connect', icon: 'watch', kind: 'oauth', brings: 'Every new ride from your Garmin, sent by Garmin Connect as soon as it syncs.',
    note: 'Your outdoor rides come from Garmin from the first one it sends; Garmin doesn\'t send history, so bring older rides in from Garmin Connect\'s export (Ride files, below) or through Strava; from then on Strava\'s copies of outdoor rides aren\'t counted. Turn off activity sharing in Garmin Connect and new rides stop.',
    leaving: 'CadenceIQ ends its access at Garmin Connect and deletes the rides it saved from Garmin. Rides from Strava, Zwift and uploads stay.' },
  { key: 'zwift', bucket: 'indoor', short: 'Indoor rides', name: 'Zwift', icon: 'bike', kind: 'local', brings: 'Your Zwift rides, with Zwift\'s numbers: through Garmin Connect online, as .fit files you upload (many at once), or from the Zwift folder when CadenceIQ runs on your computer.',
    note: 'Zwift is the record for its indoor rides. It has no public API, so: in Zwift, open Settings → Connections and connect Garmin Connect; with Garmin Connect connected here, each Zwift ride then arrives as an indoor ride, counted as Zwift. For older rides, download the .fit files from your activities on zwift.com and upload them all at once with ↑ Upload .fit on the calendar. A Garmin or Strava copy of the same ride counts once, with Zwift\'s numbers.' },
  { key: 'upload', bucket: 'extra', short: 'Any ride file, or your whole history', name: 'Ride files', icon: 'upload', kind: 'upload', brings: 'A ride file from any device (↑ Upload .fit on the calendar), or your whole ride history from Garmin Connect\'s or Strava\'s export.' },
  { key: 'strava', bucket: 'extra', short: 'Gear mileage, segments and your ride history', name: 'Strava', icon: 'activity', kind: 'oauth', brings: 'Extras only Strava has: your bikes\' mileage and your ride history (the last 2 years), plus rides from devices CadenceIQ doesn\'t connect to yet. Rides you do in CadenceIQ\'s ride view go to your Strava by themselves.',
    note: 'Rides come from the device that recorded them (Garmin outdoors, Zwift indoors). Strava fills in your outdoor history until your first outdoor Garmin ride; after that, outdoor rides come from Garmin only. Zwift rides can come through Garmin Connect instead.',
    leaving: 'CadenceIQ stops reading Strava, gives up its access there and deletes the rides it saved from Strava (Strava\'s terms). Garmin, Zwift, Whoop and uploaded rides stay, and rides already sent to Strava stay there.' },
  { key: 'whoop', bucket: 'wearable', short: 'Recovery, sleep and strain', name: 'Whoop', icon: 'heart-pulse', kind: 'oauth', brings: 'Recovery, HRV, sleep and strain, for your daily readiness, plus the calories and strain of each ride.',
    note: 'Whoop is the record for health: recovery, sleep, calories and strain. Its workouts don\'t show as rides; the ride comes from your Garmin or Zwift.',
    leaving: 'CadenceIQ stops reading Whoop. Recovery days already saved stay.' },
  { key: 'oura', bucket: 'wearable', short: 'Readiness, sleep and HRV', name: 'Oura Ring', icon: 'circle-dot', kind: 'oauth', brings: 'Oura\'s readiness score, HRV, resting heart rate, sleep and the day\'s calories, for your daily readiness.',
    note: 'Oura is the record for health while it\'s your wearable: its readiness is used as your recovery, with HRV, resting heart rate and sleep from your main sleep. Days are read when you open CadenceIQ and each night (the last 180 days the first time). CadenceIQ only reads Oura, and Oura data is never sent to the AI coach. Until Oura approves CadenceIQ, only 10 riders can connect.',
    leaving: 'CadenceIQ stops reading Oura and gives up its access there. Days already saved stay.' },
  { key: 'apple', bucket: 'wearable', short: 'Sleep, HRV and heart rate', name: 'Apple Watch', icon: 'watch', kind: 'key', brings: 'Last night\'s sleep, HRV and resting heart rate, and yesterday\'s calories, from Apple Health each morning.',
    note: 'Apple Health has no web connection, so a Shortcut on your iPhone sends the day each morning with your own key. Apple gives no recovery score yet, so readiness reads the rest; HRV is Apple\'s (SDNN), compared only with your own days.',
    leaving: 'Your key stops working, so the Shortcut can\'t send days any more. Days already saved stay.' },
  { key: 'garmin_watch', health: 'garmin', link: 'garmin', bucket: 'wearable', short: 'Sleep, HRV and heart rate', name: 'Garmin watch', icon: 'watch', kind: 'linked',
    brings: 'Last night\'s sleep and HRV, your resting heart rate and the day\'s calories from your Garmin watch, through Garmin Connect.',
    note: 'Your Garmin watch can be your wearable instead of a Whoop or Oura: connect Garmin Connect (under Bike computers) and keep health data sharing on for CadenceIQ in Garmin Connect. Garmin sends each day when your watch syncs; there\'s no history before you connect. Garmin gives no recovery score here, so CadenceIQ works one out from your HRV, resting heart rate and sleep against your own last 30 days. Garmin health data is never sent to the AI coach. Disconnecting Garmin Connect deletes the days saved from it.' },
  { key: 'google', bucket: 'calendar', short: 'Your busy times, read only', name: 'Google Calendar', icon: 'calendar', kind: 'oauth', brings: 'Your busy times, so the free time for riding is worked out. Read only.',
    note: 'Meetings and events for today and the next 7 days become blocks in each day\'s schedule, together with any calendar added by link below (a meeting on both counts once). Today\'s count toward readiness on the Overview, where you can edit or remove any of them; the calendar and the week strip show the hours booked each day. All-day events, declined invites and events marked free are left out. CadenceIQ never changes your calendar.',
    leaving: 'CadenceIQ stops reading your calendar and gives up its access. Blocks it added to today and the coming days go the next time your calendars are read; ones you edited stay.' },
  { key: 'wahoo', bucket: 'bike', short: 'Rides direct from your Wahoo', name: 'Wahoo', icon: 'navigation', kind: 'oauth', account: { label: 'Your Wahoo account', url: WAHOO_ACCOUNT_URL }, brings: 'Every ride from your Wahoo ELEMNT or the Wahoo app, sent by Wahoo as soon as it uploads, plus your last 90 days when you connect.',
    note: 'Your outdoor rides come from your Wahoo, like a Garmin\'s: from your first Wahoo ride on, Strava\'s copies of outdoor rides aren\'t counted. Indoor rides on a Wahoo trainer count as indoor rides, and an indoor platform (Zwift, MyWhoosh, Rouvy) stays their record. Rides other apps sent to Wahoo aren\'t shared by Wahoo. CadenceIQ only reads Wahoo, and Wahoo rides aren\'t sent to the AI coach. Riding a Hammerhead, Coros or Apple Watch? Upload their .fit files or your export under Ride files.',
    leaving: 'CadenceIQ ends its access at Wahoo and deletes the rides it saved from Wahoo. Rides from Garmin, Strava, Zwift and uploads stay.' },
  { key: 'mywhoosh', bucket: 'indoor', short: 'Indoor rides', name: 'MyWhoosh', icon: 'bike', kind: 'synced', via: 'Comes through Strava or a .fit upload', brings: 'Your MyWhoosh rides as indoor rides, with MyWhoosh\'s numbers.',
    note: 'MyWhoosh has no public API. Connect MyWhoosh to Strava (in MyWhoosh\'s connected apps) and its rides come in with the Strava sync, or export a ride\'s .fit file from MyWhoosh and upload it on the calendar. CadenceIQ recognises MyWhoosh\'s rides and counts each once, as an indoor ride with MyWhoosh\'s numbers, even when your Garmin or Strava has a copy too.' },
  { key: 'rouvy', bucket: 'indoor', short: 'Indoor rides', name: 'Rouvy', icon: 'bike', kind: 'synced', via: 'Comes through Garmin Connect, Strava or a .fit upload', brings: 'Your Rouvy rides as indoor rides, with Rouvy\'s numbers.',
    note: 'Rouvy has no public API. Turn on Rouvy\'s Garmin Connect or Strava sync (in Rouvy\'s connected apps) and its rides come in with those, or export a ride\'s .fit file and upload it on the calendar. CadenceIQ recognises Rouvy\'s rides and counts each once, as an indoor ride with Rouvy\'s numbers, even when another source has a copy too.' },
  { key: 'fitbit', bucket: 'wearable', short: 'Sleep, HRV and heart rate', name: 'Fitbit', icon: 'watch', kind: 'soon', story: 'CIQ-171', brings: 'Sleep, HRV, resting heart rate and calories from your Fitbit.' },
]

// The buckets, in the order they're shown, with what each is the record for (CIQ-166).
export const BUCKETS = [
  { key: 'bike', title: 'Bike computers', role: 'Your outdoor rides come from here.' },
  { key: 'indoor', title: 'Indoor platforms', role: 'Your indoor rides come from here.' },
  { key: 'wearable', title: 'Wearables', role: 'Recovery, HRV, sleep and calories come only from your wearable. It\'s optional: without one, readiness works from your riding and your day, and nothing counts against you.' },
  { key: 'calendar', title: 'Calendars', role: 'Every calendar you add counts as one: busy time for today and the next 7 days goes on each day\'s schedule, and a meeting on two calendars counts once.' },
  { key: 'extra', title: 'Extras', role: 'Not a source of rides or health: a file from any device, and what only Strava has.' },
]

// Rows (or sources) by bucket, in BUCKETS order: [{ ...bucket, rows }], empty buckets left out.
export function byBucket(rows) {
  return BUCKETS.map(b => ({ ...b, rows: rows.filter(r => r.bucket === b.key) })).filter(b => b.rows.length)
}

// The recovery_days source (and profiles.health_source value) a wearable row brings.
export const healthKey = r => r.health ?? r.key

// Wearables that can be the health source.
export const WEARABLES = SOURCES.filter(s => s.bucket === 'wearable').map(healthKey)

// The one wearable whose health data counts (CIQ-166): the rider's choice while it's connected,
// else the first connected wearable in SOURCES order, else null (no wearable: health isn't read).
// rows: connectionRows(); chosen: profiles.health_source.
export function healthSource(rows, chosen) {
  const connected = rows.filter(r => r.bucket === 'wearable' && r.state === 'connected').map(healthKey)
  return connected.includes(chosen) ? chosen : connected[0] ?? null
}

const fmtDate = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const fmtDay = day => fmtDate(`${day}T12:00:00`) // a 'YYYY-MM-DD' date, never shifted by time zone

// Strava's athlete limit (CIQ-140): a new Strava app lets only a few riders connect until Strava
// reviews it (CIQ-139). Full → no Connect, these words and the other ways to bring rides in.
export const STRAVA_FULL = 'Strava isn\'t taking new riders for CadenceIQ yet'
export const STRAVA_INSTEAD = 'Your rides can come in without it: connect Garmin Connect (Zwift can send its rides to Garmin Connect too), or upload a .fit file from any device on the calendar.'
export const STRAVA_WAITING = 'Saved: this row will say when Strava has room'
export const STRAVA_RECONNECT = 'Reconnect to let CadenceIQ add the rides you do in its ride view to your Strava.'
export const STRAVA_OPEN = 'Strava has room now: connect when you\'re ready'
// No limit set on the server: Connect shows, with a word on what to do if Strava says no.
export const STRAVA_LIMIT_HINT = 'If Strava says "Limit of connected athletes exceeded", come back here and use Garmin or a .fit upload.'

// Each source with what to show. statuses: { strava, whoop, google, garmin, apple, oura, wahoo } as their /status endpoints
// give them (undefined while checking, null when the server can't be reached) and zwift
// (getZwiftStatus()); stravaSync: StravaContext's sync; lastRuns: { provider: sync_runs row };
// stravaWaiting: the rider asked to be told when Strava has room (CIQ-140).
// → [{ ...source, state, line, canConnect, canDisconnect, detail, alert }] where alert = the nightly
// sync failed ALERT_NIGHTS+ runs in a row (CIQ-33), and state is
// checking | unreachable | connected | available | full | not_set_up | via | soon.
// Where Zwift's rides come from on the hosted app (CIQ-128): Zwift syncs to Garmin Connect; files can be uploaded.
export const ZWIFT_VIA = 'Comes through Garmin Connect or a .fit upload'

export function connectionRows({ strava, whoop, google, zwift, garmin, apple, oura, wahoo }, { stravaSync, lastRuns = {}, stravaWaiting = false } = {}) {
  const status = { strava, whoop, google, garmin, apple, oura, wahoo }
  return SOURCES.map(s => {
    if (s.kind === 'soon') return { ...s, state: 'soon', line: 'Coming soon' }
    if (s.kind === 'upload') return { ...s, state: 'available', line: 'Always available' }
    if (s.kind === 'synced') return { ...s, state: 'via', line: s.via }
    if (s.kind === 'local') {
      if (zwift === undefined) return { ...s, state: 'checking', line: 'Checking…' }
      if (zwift === null) return { ...s, state: 'unreachable', line: 'Can\'t reach the CadenceIQ server' }
      if (zwift.hosted) return { ...s, state: 'via', line: ZWIFT_VIA } // CIQ-128
      if (zwift.found) return { ...s, state: 'connected', line: `Reading ${zwift.count} ride file${zwift.count === 1 ? '' : 's'} from Documents/Zwift/Activities` }
      return { ...s, state: 'not_set_up', line: 'No Zwift folder on the computer running CadenceIQ' }
    }
    if (s.kind === 'linked') return linkedRow(s, status[s.link])
    const st = status[s.key]
    if (st === undefined) return { ...s, state: 'checking', line: 'Checking…' }
    if (st === null) return { ...s, state: 'unreachable', line: 'Can\'t reach the CadenceIQ server' }
    if (st.connected) {
      const since = st.connectedAt ? ` · since ${fmtDate(st.connectedAt)}` : ''
      // Connected before Strava was asked for write access (CIQ-208): Reconnect lets rides go there.
      const reconnect = s.key === 'strava' && st.canUpload === false
      return { ...s, state: 'connected', line: st.name ? `Connected as ${st.name}${since}` : `Connected${since}`, canDisconnect: true, detail: detailFor(s.key, stravaSync, lastRuns[s.key], st), alert: streakAlert(lastRuns[s.key]?.failedNights, s.key === 'strava'),
        ...(reconnect ? { reconnect: true, hint: STRAVA_RECONNECT } : {}) }
    }
    if (st.configured === false) return { ...s, state: 'not_set_up', line: 'Not set up on this server yet' }
    if (s.key === 'strava' && st.full) return { ...s, state: 'full', line: STRAVA_FULL, instead: STRAVA_INSTEAD, waiting: Boolean(stravaWaiting) }
    const hint = s.key === 'strava' && st.limit == null ? STRAVA_LIMIT_HINT : null
    // A rider who asked to be told (CIQ-140) hears it here, the next time they look.
    const line = s.key === 'strava' && stravaWaiting ? STRAVA_OPEN : 'Not connected'
    return { ...s, state: 'available', line, canConnect: true, hint }
  })
}

// A Garmin watch (CIQ-177): health through the Garmin Connect connection. Coming soon until the
// owner turns Garmin's health data on for our app (healthApi); Connect starts Garmin's login;
// connected, it counts only while the rider shares health data with us at Garmin.
export const GARMIN_HEALTH_OFF = 'Health data sharing is off in Garmin Connect: turn it on for CadenceIQ there'
function linkedRow(s, st) {
  if (st === undefined) return { ...s, state: 'checking', line: 'Checking…' }
  if (st === null) return { ...s, state: 'unreachable', line: 'Can\'t reach the CadenceIQ server' }
  if (!st.healthApi) return { ...s, state: 'soon', line: 'Coming soon' }
  if (!st.connected) return { ...s, state: 'available', line: 'Connect Garmin Connect to use your watch', canConnect: true, connectKey: s.link }
  if (st.health === false) return { ...s, state: 'not_set_up', line: GARMIN_HEALTH_OFF }
  return { ...s, state: 'connected', line: 'Through Garmin Connect', canDisconnect: false,
    detail: st.lastDay ? `Last day received ${fmtDay(st.lastDay)}` : 'Sleep, HRV and resting heart rate arrive when your watch syncs' }
}

// The line under a connected source: Strava's saved rides (or its import), else the nightly
// job's last run.
function detailFor(key, stravaSync, run, st) {
  if (key === 'apple') return st?.lastDay ? `Last day received ${fmtDay(st.lastDay)}` : 'Waiting for the first day from your Shortcut'
  if (key === 'wahoo' && !run?.finished_at) return 'New rides arrive when your Wahoo uploads'
  if (key === 'garmin') return st?.activities === false ? 'Activity sharing is off in Garmin Connect: new rides won\'t arrive' : 'New rides arrive when your Garmin syncs'
  if (key === 'strava' && stravaSync) {
    if (stravaSync.state === 'syncing') return stravaSync.summary?.count ? `Syncing… ${stravaSync.summary.count} rides saved so far` : 'Importing the last 2 years of rides…'
    if (stravaSync.summary?.count) return `${stravaSync.summary.count} activities saved · newest ${fmtDate(stravaSync.summary.newest)}`
    if (stravaSync.summary) return 'No activities saved yet'
  }
  if (run?.finished_at) return run.status === 'ok' ? `Last nightly sync ${fmtDate(run.finished_at)}` : `Last nightly sync failed ${fmtDate(run.finished_at)}`
  return null
}

// How many sources the rider has connected (oauth ones and the Apple Health key), for the first-sign-in step.
export const connectedCount = rows => rows.filter(r => (r.kind === 'oauth' || r.kind === 'key') && r.state === 'connected').length

// Opens Settings from anywhere: window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' })).
export const OPEN_SETTINGS = 'ciq:open-settings'
// …or from another page: /athlete?settings=connections (the account page, CIQ-96).
export const SETTINGS_PARAM = 'settings'

// The landing page's word for a source (CIQ-41): hosted, Zwift rides arrive through Garmin Connect or uploads (CIQ-128);
// MyWhoosh and Rouvy through what they sync to (CIQ-172).
export const landingStatus = s => (s.kind === 'soon' ? 'Coming soon' : s.kind === 'linked' ? 'Coming soon' : s.kind === 'local' ? ZWIFT_VIA : s.kind === 'synced' ? s.via : 'Available')
