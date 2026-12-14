// Every app CadenceIQ connects to or will (CIQ-94), defined once: the first-sign-in Connect your
// apps step, Settings → Connections, the Getting started checklist and the landing page's
// "Connects to" (CIQ-41) all read this list. Ride sources come first, device first (CIQ-116):
// rides straight from where they're recorded; Strava adds extras and history. One source of truth
// per kind of data (CIQ-120, lib/mergeActivities.js): outdoor rides from the device, indoor rides
// from Zwift, health (recovery, sleep, calories, strain) from the wearable.
//
// kind: 'oauth'  connect through the provider's login (status from /api/<key>/status)
//       'local'  read from the computer that runs the API (Zwift's folder)
//       'upload' always there: a file the rider uploads
//       'soon'   not available yet; story = the backlog story that brings it
// group: 'calendar' for calendars (CIQ-127): listed together under Calendars, with the
//        calendars added by link (Outlook, iCloud, …), and merged into one schedule.
// short: a few words for the landing page; note: more about it (Settings); leaving: what Disconnect does, shown before it's confirmed.
import { streakAlert } from './syncHealth'

export const SOURCES = [
  { key: 'garmin', short: 'Rides direct from your Garmin', name: 'Garmin Connect', icon: 'watch', kind: 'oauth', brings: 'Every new ride from your Garmin, sent by Garmin Connect as soon as it syncs.',
    note: 'Your outdoor rides come from Garmin from the first one it sends; older rides come through Strava (Garmin doesn\'t send history), and from then on Strava\'s copies of outdoor rides aren\'t counted. Turn off activity sharing in Garmin Connect and new rides stop.',
    leaving: 'CadenceIQ ends its access at Garmin Connect and deletes the rides it saved from Garmin. Rides from Strava, Zwift and uploads stay.' },
  { key: 'zwift', short: 'Indoor rides', name: 'Zwift', icon: 'bike', kind: 'local', brings: 'Your Zwift rides: through Strava online, or from the Zwift folder when CadenceIQ runs on your computer.',
    note: 'Zwift is the record for indoor rides. It has no public API, so online, connect Zwift to Strava (Zwift settings → Connections) and your Zwift rides come in with the Strava sync; a Garmin copy of the same ride counts once, with Zwift\'s numbers.' },
  { key: 'upload', short: 'Any ride file', name: '.fit upload', icon: 'upload', kind: 'upload', brings: 'A ride file from any device: ↑ Upload .fit on the calendar.' },
  { key: 'strava', short: 'Gear mileage, segments and your ride history', name: 'Strava', icon: 'activity', kind: 'oauth', brings: 'Extras only Strava has: your bikes\' mileage and your ride history (the last 2 years), plus rides from devices CadenceIQ doesn\'t connect to yet.',
    note: 'Rides come from the device that recorded them (Garmin outdoors, Zwift indoors). Strava fills in your outdoor history until your first Garmin ride; after that, outdoor rides come from Garmin only. Zwift rides still come through Strava.',
    leaving: 'CadenceIQ stops reading Strava, gives up its access there and deletes the rides it saved from Strava (Strava\'s terms). Garmin, Zwift, Whoop and uploaded rides stay.' },
  { key: 'whoop', short: 'Recovery, sleep and strain', name: 'Whoop', icon: 'heart-pulse', kind: 'oauth', brings: 'Recovery, HRV, sleep and strain, for your daily readiness, plus the calories and strain of each ride.',
    note: 'Whoop is the record for health: recovery, sleep, calories and strain. Its workouts don\'t show as rides; the ride comes from your Garmin or Zwift.',
    leaving: 'CadenceIQ stops reading Whoop. Recovery days already saved stay.' },
  { key: 'google', group: 'calendar', short: 'Your busy times, read only', name: 'Google Calendar', icon: 'calendar', kind: 'oauth', brings: 'Your busy times, so the free time for riding is worked out. Read only.',
    note: 'Meetings and events for today and the next 7 days become blocks in each day\'s schedule, together with any calendar added by link below (a meeting on both counts once). Today\'s count toward readiness on the Overview, where you can edit or remove any of them; the calendar and the week strip show the hours booked each day. All-day events, declined invites and events marked free are left out. CadenceIQ never changes your calendar.',
    leaving: 'CadenceIQ stops reading your calendar and gives up its access. Blocks it added to today and the coming days go the next time your calendars are read; ones you edited stay.' },
  { key: 'wahoo', short: 'Rides and workouts', name: 'Wahoo', icon: 'navigation', kind: 'soon', story: 'CIQ-56', brings: 'Rides and workouts sent to your head unit.' },
  { key: 'oura', short: 'Sleep and readiness', name: 'Oura Ring', icon: 'circle-dot', kind: 'soon', brings: 'Sleep and readiness from your ring.' },
  { key: 'apple', short: 'Workouts and heart rate', name: 'Apple Watch', icon: 'watch', kind: 'soon', brings: 'Workouts, heart rate and sleep from Apple Health.' },
]

const fmtDate = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// Strava's athlete limit (CIQ-140): a new Strava app lets only a few riders connect until Strava
// reviews it (CIQ-139). Full → no Connect, these words and the other ways to bring rides in.
export const STRAVA_FULL = 'Strava isn\'t taking new riders for CadenceIQ yet'
export const STRAVA_INSTEAD = 'Your rides can come in without it: connect Garmin Connect (Zwift can send its rides to Garmin Connect too), or upload a .fit file from any device on the calendar.'
export const STRAVA_WAITING = 'Saved: this row will say when Strava has room'
export const STRAVA_OPEN = 'Strava has room now: connect when you\'re ready'
// No limit set on the server: Connect shows, with a word on what to do if Strava says no.
export const STRAVA_LIMIT_HINT = 'If Strava says "Limit of connected athletes exceeded", come back here and use Garmin or a .fit upload.'

// Each source with what to show. statuses: { strava, whoop, google, garmin } as their /status endpoints
// give them (undefined while checking, null when the server can't be reached) and zwift
// (getZwiftStatus()); stravaSync: StravaContext's sync; lastRuns: { provider: sync_runs row };
// stravaWaiting: the rider asked to be told when Strava has room (CIQ-140).
// → [{ ...source, state, line, canConnect, canDisconnect, detail, alert }] where alert = the nightly
// sync failed ALERT_NIGHTS+ runs in a row (CIQ-33), and state is
// checking | unreachable | connected | available | full | not_set_up | via_strava | soon.
export function connectionRows({ strava, whoop, google, zwift, garmin }, { stravaSync, lastRuns = {}, stravaWaiting = false } = {}) {
  const status = { strava, whoop, google, garmin }
  return SOURCES.map(s => {
    if (s.kind === 'soon') return { ...s, state: 'soon', line: 'Coming soon' }
    if (s.kind === 'upload') return { ...s, state: 'available', line: 'Always available' }
    if (s.kind === 'local') {
      if (zwift === undefined) return { ...s, state: 'checking', line: 'Checking…' }
      if (zwift === null) return { ...s, state: 'unreachable', line: 'Can\'t reach the CadenceIQ server' }
      if (zwift.hosted) return { ...s, state: 'via_strava', line: 'Comes through Strava' }
      if (zwift.found) return { ...s, state: 'connected', line: `Reading ${zwift.count} ride file${zwift.count === 1 ? '' : 's'} from Documents/Zwift/Activities` }
      return { ...s, state: 'not_set_up', line: 'No Zwift folder on the computer running CadenceIQ' }
    }
    const st = status[s.key]
    if (st === undefined) return { ...s, state: 'checking', line: 'Checking…' }
    if (st === null) return { ...s, state: 'unreachable', line: 'Can\'t reach the CadenceIQ server' }
    if (st.connected) {
      const since = st.connectedAt ? ` · since ${fmtDate(st.connectedAt)}` : ''
      return { ...s, state: 'connected', line: st.name ? `Connected as ${st.name}${since}` : `Connected${since}`, canDisconnect: true, detail: detailFor(s.key, stravaSync, lastRuns[s.key], st), alert: streakAlert(lastRuns[s.key]?.failedNights, s.key === 'strava') }
    }
    if (st.configured === false) return { ...s, state: 'not_set_up', line: 'Not set up on this server yet' }
    if (s.key === 'strava' && st.full) return { ...s, state: 'full', line: STRAVA_FULL, instead: STRAVA_INSTEAD, waiting: Boolean(stravaWaiting) }
    const hint = s.key === 'strava' && st.limit == null ? STRAVA_LIMIT_HINT : null
    // A rider who asked to be told (CIQ-140) hears it here, the next time they look.
    const line = s.key === 'strava' && stravaWaiting ? STRAVA_OPEN : 'Not connected'
    return { ...s, state: 'available', line, canConnect: true, hint }
  })
}

// The line under a connected source: Strava's saved rides (or its import), else the nightly
// job's last run.
function detailFor(key, stravaSync, run, st) {
  if (key === 'garmin') return st?.activities === false ? 'Activity sharing is off in Garmin Connect: new rides won\'t arrive' : 'New rides arrive when your Garmin syncs'
  if (key === 'strava' && stravaSync) {
    if (stravaSync.state === 'syncing') return stravaSync.summary?.count ? `Syncing… ${stravaSync.summary.count} rides saved so far` : 'Importing the last 2 years of rides…'
    if (stravaSync.summary?.count) return `${stravaSync.summary.count} activities saved · newest ${fmtDate(stravaSync.summary.newest)}`
    if (stravaSync.summary) return 'No activities saved yet'
  }
  if (run?.finished_at) return run.status === 'ok' ? `Last nightly sync ${fmtDate(run.finished_at)}` : `Last nightly sync failed ${fmtDate(run.finished_at)}`
  return null
}

// How many sources the rider has connected (oauth ones), for the first-sign-in step.
export const connectedCount = rows => rows.filter(r => r.kind === 'oauth' && r.state === 'connected').length

// Opens Settings from anywhere: window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' })).
export const OPEN_SETTINGS = 'ciq:open-settings'
// …or from another page: /athlete?settings=connections (the account page, CIQ-96).
export const SETTINGS_PARAM = 'settings'

// The landing page's word for a source (CIQ-41): hosted, Zwift rides arrive through Strava.
export const landingStatus = s => (s.kind === 'soon' ? 'Coming soon' : s.kind === 'local' ? 'Through Strava' : 'Available')
