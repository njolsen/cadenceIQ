import { garminLabel } from '../../lib/garmin'
import { toIsoDate } from '../../lib/dates'
import { memberName, eventWhen } from './groups'

// The Social feed: the groups' events from group_feed() (CIQ-194: the last 30 days of events
// posted, who's going and races members share) and rides from the server (CIQ-125). Pure helpers.

// A few fixed reactions, no comments. The icons are drawn by FeedRow.
export const REACTIONS = [
  { kind: 'nice', label: 'Nice' },
  { kind: 'fire', label: 'Strong' },
  { kind: 'cheer', label: 'Cheers' },
]

const PRIORITY = { A: 'A race', B: 'B race', C: 'C race' }

// A row from group_feed() → a feed item.
export function feedItem(r) {
  return {
    key: r.item_key, kind: r.kind, groupId: r.group_id, groupName: r.group_name ?? '',
    userId: r.user_id, firstName: r.first_name ?? '', lastInitial: r.last_initial ?? '',
    avatarUrl: r.avatar_url ?? null, at: r.at, detail: r.detail ?? {},
  }
}

// '1h 30m', '45m'
export function rideTime(seconds) {
  const m = Math.round((seconds ?? 0) / 60)
  if (m < 60) return `${m}m`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

const SOURCE_LABELS = { cadenceiq: 'Ridden in CadenceIQ', zwift: 'Zwift', upload: 'Uploaded file', manual: 'Added by hand', wahoo: 'Wahoo', strava: 'Strava' }
const round1 = v => Math.round(v * 10) / 10

// A ride card's line under the name: 'Ridden in CadenceIQ · Indoor · Tuesday crew · Friend'.
export function rideSubline(ride) {
  return [ride.source === 'garmin' ? garminLabel(ride) : SOURCE_LABELS[ride.source], ride.indoor && 'Indoor', ...(ride.groups ?? []), ride.friend && 'Friend']
    .filter(Boolean).join(' · ')
}

// The numbers a card shows, in the rider's units: [{ label, value, unit }]. Only what the server
// sent, so only what the ride's owner shares.
export function rideStats(ride, units) {
  const metric = units === 'metric'
  const out = []
  const add = (label, value, unit = '') => out.push({ label, value, unit })
  if (ride.distanceM) {
    const d = metric ? ride.distanceM / 1000 : ride.distanceM / 1609.344
    add('Distance', String(d >= 100 ? Math.round(d) : round1(d)), metric ? 'km' : 'mi')
  }
  if (ride.movingS) add(ride.distanceM && !ride.indoor ? 'Moving time' : 'Time', rideTime(ride.movingS))
  if (ride.climbM >= 1 && !ride.indoor) {
    add('Climbing', Math.round(metric ? ride.climbM : ride.climbM * 3.28084).toLocaleString('en-US'), metric ? 'm' : 'ft')
  }
  if (ride.distanceM && ride.movingS && !ride.indoor) {
    const v = ride.distanceM / ride.movingS * (metric ? 3.6 : 2.236936)
    add('Avg speed', String(round1(v)), metric ? 'km/h' : 'mph')
  }
  if (ride.tss && ride.indoor) add('TSS', String(Math.round(ride.tss)))
  if (ride.avgPower) add('Avg power', String(Math.round(ride.avgPower)), 'W')
  if (ride.avgHr) add('Heart rate', String(Math.round(ride.avgHr)), 'bpm')
  return out
}

// Rides (a page at a time) and the groups' events in one list by day. While older rides are
// still to load, events older than the oldest ride shown wait for them.
export function mergeFeed(events, rides, more) {
  const rideItems = rides.map(r => ({ kind: 'ride', key: `ride:${r.id}`, at: r.at, ride: r }))
  const oldest = more && rides.length ? new Date(rides[rides.length - 1].at) : null
  return [...rideItems, ...events.filter(e => e.kind !== 'ride' && (!oldest || new Date(e.at) >= oldest))]
}

// What the row says after the name: { action, what, note }. 'is going to' · 'Tuesday hammer' · 'Sat 14 Dec · 7:00 am'.
export function feedText(item, locale) {
  const d = item.detail
  switch (item.kind) {
    case 'event': return { action: 'posted', what: d.title, note: d.startsAt ? eventWhen(d.startsAt, locale) : '' }
    case 'rsvp': return { action: d.status === 'maybe' ? 'might go to' : 'is going to', what: d.title, note: d.startsAt ? eventWhen(d.startsAt, locale) : '' }
    case 'race': {
      const day = d.date ? new Date(`${d.date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
      return { action: 'is racing', what: d.name, note: [PRIORITY[d.priority], day].filter(Boolean).join(' · ') }
    }
    default: return { action: '', what: '', note: '' }
  }
}

export const actorName = item => memberName(item)

// '20m ago', '3h ago' within a day; older rows sit under their day's heading, so they show the
// time of day ('5:05 PM') rather than a relative day that could disagree with the heading.
export function timeAgo(at, now = Date.now(), locale) {
  const s = Math.max(0, (now - new Date(at).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return new Date(at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
}

// Newest first, in days: [{ date, title: 'Today' | 'Yesterday' | 'Mon, Dec 14', items }].
export function feedByDay(items, today = new Date()) {
  const todayIso = toIsoDate(today)
  const y = new Date(today); y.setDate(y.getDate() - 1)
  const yesterdayIso = toIsoDate(y)
  const days = new Map()
  for (const it of [...items].sort((a, b) => new Date(b.at) - new Date(a.at))) {
    const date = toIsoDate(new Date(it.at))
    if (!days.has(date)) days.set(date, [])
    days.get(date).push(it)
  }
  return [...days].map(([date, list]) => ({
    date, items: list,
    title: date === todayIso ? 'Today' : date === yesterdayIso ? 'Yesterday'
      : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
  }))
}

// Reaction rows → { [itemKey]: { [kind]: { count, mine } } }
export function reactionSummary(rows, me) {
  const out = {}
  for (const r of rows ?? []) {
    const k = r.item_key ?? r.itemKey
    const slot = ((out[k] ??= {})[r.kind] ??= { count: 0, mine: false })
    slot.count += 1
    if ((r.user_id ?? r.userId) === me) slot.mine = true
  }
  return out
}

// After the rider taps a reaction: the summary as it will be, before the save comes back.
export function toggleReaction(summary, key, kind) {
  const was = summary[key]?.[kind] ?? { count: 0, mine: false }
  const now = was.mine ? { count: Math.max(0, was.count - 1), mine: false } : { count: was.count + 1, mine: true }
  return { ...summary, [key]: { ...summary[key], [kind]: now } }
}
