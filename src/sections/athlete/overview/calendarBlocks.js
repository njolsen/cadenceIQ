// Today's calendar events as schedule blocks: Google Calendar (CIQ-20) and calendars added by
// ICS link (CIQ-81). Pure; useCalendars fetches the events and saves the day, ScheduleBlocks
// edits the blocks.
//
// A block from a calendar carries source ('google' | 'ics'), cal (which calendar: 'google' or
// 'ics:<feed id>'), calName (shown on the block) and its event's id. The calendar keeps it up
// to date (time and title) until the rider edits it (edited: true), and a block the rider
// removes is remembered in the day's calendar.ignored so it doesn't come back.

import { toIsoDate } from '../../../lib/dates'

const pad = n => String(n).padStart(2, '0')
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`

// The local day as two instants, for the API (only the browser knows the rider's time zone).
export function localDayRange(date) {
  const start = new Date(`${date}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { timeMin: start.toISOString(), timeMax: end.toISOString() }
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
