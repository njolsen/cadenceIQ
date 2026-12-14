// Calendar events as schedule blocks: Google Calendar (CIQ-20) and calendars added by ICS link
// (CIQ-81, Outlook's published calendar among them), for today and the next 7 days (CIQ-127).
// Pure; useCalendars fetches the events and saves the days, ScheduleBlocks edits the blocks.
//
// A block from a calendar carries source ('google' | 'ics'), cal (which calendar: 'google' or
// 'ics:<feed id>'), calName (shown on the block) and its event's id. The calendar keeps it up
// to date (time and title) until the rider edits it (edited: true), and a block the rider
// removes is remembered in the day's calendar.ignored so it doesn't come back.

import { toIsoDate } from '../../../lib/dates'
import { addDays } from '../../../lib/pmc'
import { toDec } from './dayTime'

// Today and the next 7 days are read from the calendars (CIQ-127).
export const SYNC_DAYS = 8

const pad = n => String(n).padStart(2, '0')
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`

// `days` local days from `date` as two instants, for the API (only the browser knows the
// rider's time zone).
export function localDayRange(date, days = 1) {
  const start = new Date(`${date}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + days)
  return { timeMin: start.toISOString(), timeMax: end.toISOString() }
}

// date and the n − 1 dates after it.
export const datesFrom = (date, n) => Array.from({ length: n }, (_, i) => addDays(date, i))

// The same meeting on two calendars (work in Outlook, copied to Google) counts once.
export function uniqueEvents(events) {
  const seen = new Set()
  return events.filter(e => { const k = `${e.title}|${e.start}|${e.end}`; if (seen.has(k)) return false; seen.add(k); return true })
}

// Hours a day's blocks cover (overlaps counted once), inside wake → bed when both are known.
// Shown on the calendar's days and the week strip (CIQ-127). One decimal.
export function bookedHours(blocks = [], wake = null, bed = null) {
  const lo = wake && bed && toDec(bed) > toDec(wake) ? toDec(wake) : 0
  const hi = wake && bed && toDec(bed) > toDec(wake) ? toDec(bed) : 24
  const spans = blocks
    .map(b => [Math.max(lo, toDec(b.start)), Math.min(hi, toDec(b.end))])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0])
  let total = 0, end = -1
  for (const [s, e] of spans) {
    if (e <= end) continue
    total += e - Math.max(s, end)
    end = e
  }
  return Math.round(total * 10) / 10
}

export const CALENDAR_SOURCES = ['google', 'ics']
export const isCalendarBlock = b => CALENDAR_SOURCES.includes(b.source)
// Which calendar a block came from (blocks saved before CIQ-81 are Google's).
export const calendarOf = b => b.cal ?? (b.source === 'google' ? 'google' : null)

// An event ({ id, title, start, end } in ISO, plus for an ICS feed source: 'ics', feedId and
// calName) → a block on the local `date`, clipped to it; null when it doesn't touch the day.
export function eventBlock(event, date) {
  const s = new Date(event.start), e = new Date(event.end)
  const startDay = toIsoDate(s), endDay = toIsoDate(e)
  if (startDay > date || endDay < date || !(e > s)) return null
  const start = startDay < date ? '00:00' : clock(s)
  const end = endDay > date ? '23:59' : clock(e)
  if (end <= start) return null
  if (event.source === 'ics') {
    return { id: `ics-${event.id}`, type: 'other', label: event.title || 'Busy', start, end, source: 'ics', cal: `ics:${event.feedId}`, calName: event.calName, eventId: event.id }
  }
  return { id: `gcal-${event.id}`, type: 'other', label: event.title || 'Busy', start, end, source: 'google', eventId: event.id }
}

// The day's blocks with the calendars' events folded in → { blocks, changed }.
// Blocks the rider added are untouched; calendar blocks follow their events unless edited;
// an unedited block whose event is gone is dropped; ignored event ids are never added.
// unread: calendars that couldn't be read just now ('google', 'ics' for every link, or
// 'ics:<feed id>'): their blocks are left as they are. Blocks from a calendar that is gone
// (disconnected, link removed) go like ones whose event was deleted.
export function mergeCalendarBlocks(blocks = [], events = [], date, ignored = [], unread = []) {
  const skip = new Set(ignored)
  const notRead = b => unread.some(k => calendarOf(b) === k || calendarOf(b)?.startsWith(`${k}:`))
  const fresh = b => isCalendarBlock(b) && !notRead(b)
  const own = blocks.filter(b => !fresh(b))
  const fromCal = new Map(blocks.filter(fresh).map(b => [b.eventId, b]))
  const cal = []
  for (const ev of events) {
    if (skip.has(ev.id)) continue
    const old = fromCal.get(ev.id)
    fromCal.delete(ev.id)
    if (old?.edited) { cal.push(old); continue }
    const block = eventBlock(ev, date)
    if (block) cal.push(old ? { ...block, id: old.id } : block)
  }
  for (const old of fromCal.values()) if (old.edited) cal.push(old) // event gone, rider's version stays
  const next = [...own.filter(b => !isCalendarBlock(b)), ...[...own.filter(isCalendarBlock), ...cal].sort((a, b) => a.start.localeCompare(b.start))]
  return { blocks: next, changed: JSON.stringify(next) !== JSON.stringify(blocks) }
}

// The calendars' events folded into several saved days at once (the days after today; today
// goes through its own save queue). days: { date: saved day | undefined }. → [{ date, blocks,
// calendar }] for the days that changed (a day with nothing saved and no events isn't touched).
export function syncDays(days, events, dates, unread = [], syncedAt = new Date().toISOString()) {
  const out = []
  for (const date of dates) {
    const day = days[date]
    const { blocks, changed } = mergeCalendarBlocks(day?.blocks ?? [], events, date, day?.calendar?.ignored ?? [], unread)
    if (changed) out.push({ date, blocks, calendar: { ...(day?.calendar ?? {}), syncedAt } })
  }
  return out
}

// What a change made in the schedule editor means for calendar blocks: an edited calendar
// block is marked edited (so the calendar stops updating it), a removed one is ignored from
// then on. → { blocks, calendar } to save. calendar: the day's { ignored, syncedAt } | null.
export function applyBlockEdits(prev = [], next = [], calendar = null) {
  const before = new Map(prev.map(b => [b.id, b]))
  const kept = new Set(next.map(b => b.id))
  const blocks = next.map(b => {
    const old = before.get(b.id)
    if (!isCalendarBlock(b) || !old || b.edited) return b
    const same = old.type === b.type && old.label === b.label && old.start === b.start && old.end === b.end
    return same ? b : { ...b, edited: true }
  })
  const removed = prev.filter(b => isCalendarBlock(b) && !kept.has(b.id)).map(b => b.eventId)
  if (!removed.length) return { blocks, calendar }
  const ignored = [...new Set([...(calendar?.ignored ?? []), ...removed])]
  return { blocks, calendar: { ...(calendar ?? {}), ignored } }
}
