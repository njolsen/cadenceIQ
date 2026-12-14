import { describe, it, expect } from 'vitest'
import { eventBlock, mergeCalendarBlocks, applyBlockEdits, localDayRange, datesFrom, uniqueEvents, syncDays, bookedHours, SYNC_DAYS } from './calendarBlocks'

const DAY = '2026-12-09'
// ISO instants for local clock times, so the tests pass in any time zone.
const at = (date, h, m = 0) => { const [y, mo, d] = date.split('-').map(Number); return new Date(y, mo - 1, d, h, m).toISOString() }
const ev = (id, title, h1, h2, date = DAY, date2 = date) => ({ id, title, start: at(date, h1), end: at(date2, h2) })
const own = { id: 'b1', type: 'work', label: 'Work', start: '09:00', end: '17:00' }

describe('eventBlock', () => {
  it('turns an event into a block in local time', () => {
    expect(eventBlock(ev('e1', 'Standup', 9, 10), DAY)).toEqual({ id: 'gcal-e1', type: 'other', label: 'Standup', start: '09:00', end: '10:00', source: 'google', eventId: 'e1' })
  })
  it('clips an event that crosses midnight, and ignores one on another day', () => {
    expect(eventBlock(ev('e2', 'Red-eye', 22, 6, '2026-12-08', DAY), DAY)).toMatchObject({ start: '00:00', end: '06:00' })
    expect(eventBlock(ev('e3', 'Late', 23, 2, DAY, '2026-12-10'), DAY)).toMatchObject({ start: '23:00', end: '23:59' })
    expect(eventBlock(ev('e4', 'Tomorrow', 9, 10, '2026-12-10'), DAY)).toBeNull()
  })
  it('an untitled event reads Busy', () => {
    expect(eventBlock({ ...ev('e5', '', 12, 13) }, DAY).label).toBe('Busy')
  })
})

describe('mergeCalendarBlocks', () => {
  it("adds today's events after the rider's own blocks, sorted by time", () => {
    const { blocks, changed } = mergeCalendarBlocks([own], [ev('e2', 'Dentist', 15, 16), ev('e1', 'Standup', 9, 10)], DAY)
    expect(blocks.map(b => b.label)).toEqual(['Work', 'Standup', 'Dentist'])
    expect(changed).toBe(true)
  })
  it('follows a moved event, keeps an edited block, drops a cancelled one', () => {
    const first = mergeCalendarBlocks([own], [ev('e1', 'Standup', 9, 10), ev('e2', 'Dentist', 15, 16), ev('e3', 'Call', 18, 19)], DAY).blocks
    const edited = first.map(b => (b.eventId === 'e2' ? { ...b, type: 'family', end: '17:00', edited: true } : b))
    const { blocks } = mergeCalendarBlocks(edited, [ev('e1', 'Standup', 9, 11), ev('e2', 'Dentist', 14, 15)], DAY)
    expect(blocks.find(b => b.eventId === 'e1')).toMatchObject({ start: '09:00', end: '11:00', id: 'gcal-e1' })
    expect(blocks.find(b => b.eventId === 'e2')).toMatchObject({ start: '15:00', end: '17:00', type: 'family' })
    expect(blocks.some(b => b.eventId === 'e3')).toBe(false)
  })
  it("never brings back an event the rider removed, and reports no change when there's none", () => {
    const events = [ev('e1', 'Standup', 9, 10)]
    expect(mergeCalendarBlocks([own], events, DAY, ['e1'])).toEqual({ blocks: [own], changed: false })
    const once = mergeCalendarBlocks([own], events, DAY).blocks
    expect(mergeCalendarBlocks(once, events, DAY).changed).toBe(false)
  })
  it('an edited block stays even when its event is deleted', () => {
    const kept = { id: 'gcal-e9', type: 'other', label: 'Gone', start: '12:00', end: '13:00', source: 'google', eventId: 'e9', edited: true }
    expect(mergeCalendarBlocks([kept], [], DAY).blocks).toEqual([kept])
  })
})

describe('applyBlockEdits', () => {
  const cal = { id: 'gcal-e1', type: 'other', label: 'Standup', start: '09:00', end: '10:00', source: 'google', eventId: 'e1' }
  it('marks an edited calendar block so the calendar stops updating it', () => {
    const { blocks, calendar } = applyBlockEdits([own, cal], [own, { ...cal, end: '10:30' }], null)
    expect(blocks[1]).toMatchObject({ end: '10:30', edited: true })
    expect(calendar).toBeNull()
  })
  it('remembers a removed calendar block; own blocks change freely', () => {
    const { blocks, calendar } = applyBlockEdits([own, cal], [{ ...own, end: '18:00' }], { ignored: ['e0'], syncedAt: 'x' })
    expect(blocks).toEqual([{ ...own, end: '18:00' }])
    expect(calendar).toEqual({ ignored: ['e0', 'e1'], syncedAt: 'x' })
  })
})

describe('localDayRange', () => {
  it('spans the local day', () => {
    const { timeMin, timeMax } = localDayRange(DAY)
    expect(new Date(timeMax) - new Date(timeMin)).toBeGreaterThanOrEqual(23 * 3600000)
    expect(new Date(timeMin).getHours()).toBe(0)
  })
})

describe('calendars added by ICS link (CIQ-81)', () => {
  const ics = (id, title, h1, h2, feedId = 'f1', calName = 'Work') => ({ ...ev(id, title, h1, h2), source: 'ics', feedId, calName })

  it('an ICS event becomes a block that names its calendar', () => {
    expect(eventBlock(ics('i1', 'Review', 14, 15), DAY)).toEqual({
      id: 'ics-i1', type: 'other', label: 'Review', start: '14:00', end: '15:00', source: 'ics', cal: 'ics:f1', calName: 'Work', eventId: 'i1',
    })
  })
  it('folds Google and ICS events in together, in time order', () => {
    const { blocks } = mergeCalendarBlocks([own], [ev('g1', 'Dentist', 16, 17), ics('i1', 'Review', 14, 15)], DAY)
    expect(blocks.map(b => b.label)).toEqual(['Work', 'Review', 'Dentist'])
  })
  it('keeps the blocks of a calendar that could not be read this time', () => {
    const first = mergeCalendarBlocks([], [ev('g1', 'Dentist', 16, 17), ics('i1', 'Review', 14, 15), ics('h1', 'School run', 8, 9, 'f2', 'Home')], DAY).blocks
    // Home failed to load, and Work's meeting was cancelled.
    expect(mergeCalendarBlocks(first, [ev('g1', 'Dentist', 16, 17)], DAY, [], ['ics:f2']).blocks.map(b => b.label)).toEqual(['School run', 'Dentist'])
    // The server couldn't read any link: every ICS block stays.
    expect(mergeCalendarBlocks(first, [ev('g1', 'Dentist', 16, 17)], DAY, [], ['ics']).blocks.map(b => b.label)).toEqual(['School run', 'Review', 'Dentist'])
    // Google failed: its block stays.
    expect(mergeCalendarBlocks(first, [], DAY, [], ['google']).blocks.map(b => b.label)).toEqual(['Dentist'])
  })
  it('editing or removing an ICS block works like a Google one', () => {
    const prev = mergeCalendarBlocks([], [ics('i1', 'Review', 14, 15), ics('i2', 'Sync', 15, 16)], DAY).blocks
    const next = [{ ...prev[0], end: '14:30' }]
    const { blocks, calendar } = applyBlockEdits(prev, next, null)
    expect(blocks[0].edited).toBe(true)
    expect(calendar.ignored).toEqual(['i2'])
  })
})

describe('the next 7 days (CIQ-127)', () => {
  const at = (date, hm) => new Date(`${date}T${hm}:00`).toISOString()
  const ev = (id, date, s, e, title = 'Meeting') => ({ id, title, start: at(date, s), end: at(date, e) })

  it('localDayRange spans several local days', () => {
    const r = localDayRange('2026-12-14', 8)
    expect(new Date(r.timeMax) - new Date(r.timeMin)).toBeGreaterThanOrEqual(8 * 86400000 - 3600000)
    expect(new Date(r.timeMin)).toEqual(new Date('2026-12-14T00:00:00'))
  })
  it('datesFrom lists today and the days after', () => {
    expect(datesFrom('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
    expect(SYNC_DAYS).toBe(8)
  })
  it('uniqueEvents keeps one copy of the same meeting', () => {
    const a = ev('g1', '2026-12-15', '09:00', '10:00')
    expect(uniqueEvents([a, { ...a, id: 'ics1', source: 'ics' }, ev('g2', '2026-12-15', '11:00', '12:00')])).toHaveLength(2)
  })
  it('syncDays puts each event on its own day and skips untouched days', () => {
    const events = [ev('a', '2026-12-15', '09:00', '10:30'), ev('b', '2026-12-17', '14:00', '15:00')]
    const out = syncDays({}, events, ['2026-12-15', '2026-12-16', '2026-12-17'], [], 'now')
    expect(out.map(d => d.date)).toEqual(['2026-12-15', '2026-12-17'])
    expect(out[0].blocks).toEqual([expect.objectContaining({ start: '09:00', end: '10:30', source: 'google', eventId: 'a' })])
    expect(out[0].calendar).toEqual({ syncedAt: 'now' })
  })
  it('an event over midnight shows on both days', () => {
    const late = { id: 'n', title: 'Flight', start: at('2026-12-15', '22:00'), end: at('2026-12-16', '02:00') }
    const out = syncDays({}, [late], ['2026-12-15', '2026-12-16'], [], 'now')
    expect(out.map(d => [d.date, d.blocks[0].start, d.blocks[0].end])).toEqual([['2026-12-15', '22:00', '23:59'], ['2026-12-16', '00:00', '02:00']])
  })
  it('syncDays respects ignored events and edited blocks on saved days', () => {
    const saved = {
      '2026-12-15': { blocks: [{ id: 'gcal-a', type: 'other', label: 'Mine now', start: '08:00', end: '09:00', source: 'google', eventId: 'a', edited: true }], calendar: { ignored: ['b'] } },
    }
    const out = syncDays(saved, [ev('a', '2026-12-15', '09:00', '10:00'), ev('b', '2026-12-15', '12:00', '13:00')], ['2026-12-15'], [], 'now')
    expect(out).toEqual([])
  })
  it('a deleted event leaves its future day', () => {
    const saved = { '2026-12-16': { blocks: [{ id: 'gcal-x', type: 'other', label: 'Gone', start: '09:00', end: '10:00', source: 'google', eventId: 'x' }], calendar: null } }
    expect(syncDays(saved, [], ['2026-12-16'], [], 'now')).toEqual([{ date: '2026-12-16', blocks: [], calendar: { syncedAt: 'now' } }])
    // …unless Google couldn't be read just now
    expect(syncDays(saved, [], ['2026-12-16'], ['google'], 'now')).toEqual([])
  })
  it('bookedHours counts overlaps once and stays inside wake → bed', () => {
    const b = (start, end) => ({ start, end })
    expect(bookedHours([b('09:00', '11:00'), b('10:00', '12:30'), b('14:00', '15:00')])).toBe(4.5)
    expect(bookedHours([b('05:00', '08:00')], '06:30', '22:00')).toBe(1.5)
    expect(bookedHours([])).toBe(0)
    expect(bookedHours([b('10:00', '09:00')])).toBe(0)
  })
})
