// Today's Google Calendar events as schedule blocks (CIQ-20). Pure; AthleteSection fetches
// the events and saves the day, ScheduleBlocks edits the blocks.
//
// A block from the calendar carries source: 'google' and its event's id. The calendar keeps
// it up to date (time and title) until the rider edits it (edited: true), and a block the
// rider removes is remembered in the day's calendar.ignored so it doesn't come back.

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

// An event ({ id, title, start, end } in ISO) → a block on the local `date`, clipped to it;
// null when it doesn't touch the day.
export function eventBlock(event, date) {
  const s = new Date(event.start), e = new Date(event.end)
  const startDay = toIsoDate(s), endDay = toIsoDate(e)
  if (startDay > date || endDay < date || !(e > s)) return null
  const start = startDay < date ? '00:00' : clock(s)
  const end = endDay > date ? '23:59' : clock(e)
  if (end <= start) return null
  return { id: `gcal-${event.id}`, type: 'other', label: event.title || 'Busy', start, end, source: 'google', eventId: event.id }
}

// The day's blocks with the calendar's events folded in → { blocks, changed }.
// Blocks the rider added are untouched; calendar blocks follow their events unless edited;
// an unedited block whose event is gone is dropped; ignored event ids are never added.
export function mergeCalendarBlocks(blocks = [], events = [], date, ignored = []) {
  const skip = new Set(ignored)
  const own = blocks.filter(b => b.source !== 'google')
  const fromCal = new Map(blocks.filter(b => b.source === 'google').map(b => [b.eventId, b]))
  const cal = []
  for (const ev of events) {
    if (skip.has(ev.id)) continue
    const old = fromCal.get(ev.id)
    fromCal.delete(ev.id)
    if (old?.edited) { cal.push(old); continue }
    const fresh = eventBlock(ev, date)
    if (fresh) cal.push(old ? { ...fresh, id: old.id } : fresh)
  }
  for (const old of fromCal.values()) if (old.edited) cal.push(old) // event gone, rider's version stays
  cal.sort((a, b) => a.start.localeCompare(b.start))
  const next = [...own, ...cal]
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
    if (b.source !== 'google' || !old || b.edited) return b
    const same = old.type === b.type && old.label === b.label && old.start === b.start && old.end === b.end
    return same ? b : { ...b, edited: true }
  })
  const removed = prev.filter(b => b.source === 'google' && !kept.has(b.id)).map(b => b.eventId)
  if (!removed.length) return { blocks, calendar }
  const ignored = [...new Set([...(calendar?.ignored ?? []), ...removed])]
  return { blocks, calendar: { ...(calendar ?? {}), ignored } }
}
