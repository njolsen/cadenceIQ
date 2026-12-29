import { toIsoDate } from '../../lib/dates'

// Pure helpers for Social's events (CIQ-55, without groups since CIQ-318). Network calls are in
// services/socialApi.js.

// What an event is (CIQ-270). 'social' and 'other' are events posted before these three.
export const EVENT_KINDS = [
  { key: 'ride',   label: 'Group ride' },
  { key: 'invite', label: 'Ride' },
  { key: 'race',   label: 'Race' },
]
const OLD_KINDS = { social: 'Social', other: 'Other' }
export const kindLabel = kind => EVENT_KINDS.find(k => k.key === kind)?.label ?? OLD_KINDS[kind] ?? 'Event'

export const CATEGORIES = [
  { key: 'A', label: 'A · hardest' },
  { key: 'B', label: 'B · hard' },
  { key: 'C', label: 'C · moderate' },
  { key: 'D', label: 'D · easy' },
]

// Speeds are saved in metres per second and typed in the rider's units.
const PER_MS = { imperial: 2.236936, metric: 3.6 }
export const speedUnit = units => (units === 'metric' ? 'km/h' : 'mph')
const perMs = units => PER_MS[units === 'metric' ? 'metric' : 'imperial']
const shownSpeed = (ms, units) => (ms == null ? '' : String(Math.round(ms * perMs(units) * 10) / 10))

// '22+ mph', '19–21 mph', or '' when the poster gave no speed.
export function speedWords({ speedMin, speedMax }, units) {
  if (speedMin == null) return ''
  const low = shownSpeed(speedMin, units)
  return speedMax == null ? `${low}+ ${speedUnit(units)}` : `${low}–${shownSpeed(speedMax, units)} ${speedUnit(units)}`
}

// Typed speeds → { speed_min, speed_max }, or { error }. A is 'and up'; B to D are a range.
function speedRow(form, units) {
  const low = String(form.speedLow ?? '').trim()
  const high = form.category === 'A' ? '' : String(form.speedHigh ?? '').trim()
  if (!low && !high) return { speed_min: null, speed_max: null }
  if (!low) return { error: 'Give the slower end of the speed range too.' }
  if (form.category && form.category !== 'A' && !high) return { error: `Give a speed range for a ${form.category} ride.` }
  const ms = value => Math.round((Number(value) / perMs(units)) * 1000) / 1000
  const speed_min = ms(low), speed_max = high ? ms(high) : null
  if (![speed_min, speed_max ?? speed_min].every(v => v >= 1 && v <= 30)) return { error: 'Check the speeds.' }
  if (speed_max != null && speed_max < speed_min) return { error: 'The speed range is the wrong way round.' }
  return { speed_min, speed_max }
}

export const BIKEREG = /^https:\/\/(www\.)?bikereg\.com\//i

export const LIMITS = { title: 80, location: 120, details: 1000, url: 500 }

// 'Alex R.', 'Alex', or 'A rider' when they haven't entered a name. What other riders see.
export function memberName(m) {
  const first = String(m?.firstName ?? '').trim()
  const initial = String(m?.lastInitial ?? '').trim()
  if (!first) return initial ? `${initial}.` : 'A rider'
  return initial ? `${first} ${initial}.` : first
}

// ── events ──────────────────────────────────────────────────────────────────

const pad = n => String(n).padStart(2, '0')

// Events from 6 hours ago on, so a ride that started this morning still shows.
export const eventsSince = (now = Date.now()) => new Date(now - 6 * 3600 * 1000).toISOString()

export function emptyEventForm(today) {
  return { title: '', kind: 'ride', date: today, time: '07:00', location: '', details: '', url: '', category: '', speedLow: '', speedHigh: '', start: null }
}

// A saved event → the form's fields, in the browser's local time.
export function eventToForm(event, units) {
  const d = new Date(event.startsAt)
  return {
    title: event.title, kind: OLD_KINDS[event.kind] ? 'invite' : event.kind,
    date: toIsoDate(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    location: event.location ?? '', details: event.details ?? '', url: event.url ?? '',
    category: event.category ?? '', speedLow: shownSpeed(event.speedMin, units), speedHigh: shownSpeed(event.speedMax, units),
    start: event.start ?? null,
  }
}

// The form → { row } for group_events, or { error } saying what to fix. `now` lets a test fix the clock.
// needStart: a new event says where it starts (CIQ-328); one posted before that may stay without.
export function eventRow(form, units, now = new Date(), { needStart = true } = {}) {
  const title = String(form.title ?? '').trim()
  const location = String(form.location ?? '').trim()
  const details = String(form.details ?? '').trim()
  const url = String(form.url ?? '').trim()
  if (!title) return { error: 'Give the event a title.' }
  if (title.length > LIMITS.title) return { error: `Keep the title under ${LIMITS.title} characters.` }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date ?? '') || !/^\d{2}:\d{2}$/.test(form.time ?? '')) {
    return { error: 'Pick a date and a start time.' }
  }
  const starts = new Date(`${form.date}T${form.time}`)
  if (Number.isNaN(starts.getTime())) return { error: 'Pick a date and a start time.' }
  if (starts.getTime() < now.getTime() - 24 * 3600 * 1000) return { error: 'That date has passed.' }
  if (location.length > LIMITS.location) return { error: `Keep the place under ${LIMITS.location} characters.` }
  if (details.length > LIMITS.details) return { error: `Keep the details under ${LIMITS.details} characters.` }
  if (url && (!/^https:\/\/\S+$/.test(url) || url.length > LIMITS.url)) return { error: 'A link must start with https://' }
  if (!EVENT_KINDS.some(k => k.key === form.kind)) return { error: 'Pick what kind of event it is.' }
  if (form.kind === 'race' && !BIKEREG.test(url)) return { error: 'A race needs its BikeReg link (https://www.bikereg.com/…).' }
  const category = CATEGORIES.some(c => c.key === form.category) ? form.category : null
  const speeds = speedRow(form, units)
  if (speeds.error) return { error: speeds.error }
  if (needStart && !form.start) return { error: 'Say where it starts: use your location or tap the map.' }
  return {
    row: {
      title, kind: form.kind, starts_at: starts.toISOString(),
      location: location || null, details: details || null, url: url || null, category, ...speeds,
      start_lat: form.start?.[0] ?? null, start_lng: form.start?.[1] ?? null,
    },
  }
}

// 'Sat 14 Dec · 7:00 am' in the browser's time zone.
export function eventWhen(startsAt, locale) {
  const d = new Date(startsAt)
  const day = d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  return `${day} · ${time}`
}

// Who answered what, with names from the riders on the events. → { going, maybe, mine }
export function rsvpSummary(event, roster, me) {
  const byId = new Map((roster ?? []).map(m => [m.userId, m]))
  const names = status => (event.rsvps ?? [])
    .filter(r => r.status === status && byId.has(r.userId))
    .map(r => (r.userId === me ? 'You' : memberName(byId.get(r.userId))))
  return {
    going: names('going'),
    maybe: names('maybe'),
    mine: (event.rsvps ?? []).find(r => r.userId === me)?.status ?? null,
  }
}

// Events in date order, grouped by the local day they start. → [{ date, events }]
export function eventsByDay(events) {
  const days = new Map()
  for (const e of [...(events ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const date = toIsoDate(new Date(e.startsAt))
    if (!days.has(date)) days.set(date, [])
    days.get(date).push(e)
  }
  return [...days].map(([date, list]) => ({ date, events: list }))
}
