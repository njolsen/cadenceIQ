import { toIsoDate } from '../../lib/dates'
import { memberName, eventWhen } from './groups'

// The Social feed (CIQ-194): what the rider's groups are up to, from group_feed() (the last 30
// days: events posted, who's going, races members share, rides members share). Pure helpers.

// A few fixed reactions, no comments. The icons are drawn by FeedRow.
export const REACTIONS = [
  { kind: 'nice', label: 'Nice' },
  { kind: 'fire', label: 'Strong' },
  { kind: 'cheer', label: 'Cheers' },
]

const PRIORITY = { A: 'A race', B: 'B race', C: 'C race' }
const RIDE_GAP_MS = 15 * 60 * 1000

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

// The ride's numbers in the rider's units: '1h 30m · 42 km · 600 m up · indoor'.
export function rideLine(d, units) {
  const metric = units === 'metric'
  const parts = []
  if (d.movingS) parts.push(rideTime(d.movingS))
  if (d.distanceM) {
    const v = metric ? d.distanceM / 1000 : d.distanceM / 1609.344
    parts.push(`${v >= 100 ? Math.round(v) : Math.round(v * 10) / 10} ${metric ? 'km' : 'mi'}`)
  }
  if (d.climbM >= 1) parts.push(`${Math.round(metric ? d.climbM : d.climbM * 3.28084).toLocaleString('en-US')} ${metric ? 'm' : 'ft'} up`)
  if (d.indoor) parts.push('indoor')
  return parts.join(' · ')
}

// What the row says after the name: { action, what, note }. 'is going to' · 'Tuesday hammer' · 'Sat 14 Dec · 7:00 am'.
export function feedText(item, units, locale) {
  const d = item.detail
  switch (item.kind) {
    case 'event': return { action: 'posted', what: d.title, note: d.startsAt ? eventWhen(d.startsAt, locale) : '' }
    case 'rsvp': return { action: d.status === 'maybe' ? 'might go to' : 'is going to', what: d.title, note: d.startsAt ? eventWhen(d.startsAt, locale) : '' }
    case 'race': {
      const day = d.date ? new Date(`${d.date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
      return { action: 'is racing', what: d.name, note: [PRIORITY[d.priority], day].filter(Boolean).join(' · ') }
    }
    case 'ride': return { action: 'rode', what: '', note: rideLine(d, units) }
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

// The same ride saved twice (a Zwift file and its upload) shows once: a rider's rides in a group
// that start within 15 minutes of each other are one.
export function dedupeRides(items) {
  const kept = []
  for (const it of items) {
    if (it.kind === 'ride' && kept.some(k => k.kind === 'ride' && k.userId === it.userId && k.groupId === it.groupId
      && Math.abs(new Date(k.at) - new Date(it.at)) < RIDE_GAP_MS)) continue
    kept.push(it)
  }
  return kept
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
