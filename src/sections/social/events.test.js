import { describe, expect, it } from 'vitest'
import {
  emptyEventForm, eventRow, eventsByDay, eventToForm,
  kindLabel, memberName, rsvpSummary, speedWords,
} from './events'

const roster = [
  { userId: 'a', firstName: 'Alex', lastInitial: 'R' },
  { userId: 'b', firstName: 'Sam', lastInitial: '' },
  { userId: 'c', firstName: '', lastInitial: '' },
]

describe('memberName', () => {
  it('shows first name and last initial only', () => {
    expect(memberName(roster[0])).toBe('Alex R.')
    expect(memberName(roster[1])).toBe('Sam')
    expect(memberName(roster[2])).toBe('A rider')
    expect(memberName({ lastInitial: 'Q' })).toBe('Q.')
  })
})

describe('eventRow', () => {
  const now = new Date('2026-12-13T12:00:00')
  const form = { ...emptyEventForm('2026-12-14'), title: ' Hill reps ', location: 'Café', start: [26.25, -81.8] }

  it('builds a row in local time', () => {
    const { row } = eventRow(form, 'imperial', now)
    expect(row.title).toBe('Hill reps')
    expect(row.kind).toBe('ride')
    expect(new Date(row.starts_at).getHours()).toBe(7)
    expect(row.location).toBe('Café')
    expect(row.details).toBeNull()
    expect(row.url).toBeNull()
  })
  it('says what to fix', () => {
    expect(eventRow({ ...form, title: '' }, 'imperial', now).error).toMatch(/title/)
    expect(eventRow({ ...form, time: '' }, 'imperial', now).error).toMatch(/time/)
    expect(eventRow({ ...form, date: '2026-12-01' }, 'imperial', now).error).toMatch(/passed/)
    expect(eventRow({ ...form, url: 'http://x.test' }, 'imperial', now).error).toMatch(/https/)
    expect(eventRow({ ...form, kind: 'party' }, 'imperial', now).error).toMatch(/kind/)
    expect(eventRow({ ...form, url: 'https://bikereg.com/x' }, 'imperial', now).row.url).toBe('https://bikereg.com/x')
  })
  it('wants a start point, except on an event posted before there were any', () => {
    expect(eventRow({ ...form, start: null }, 'imperial', now).error).toMatch(/where it starts/)
    expect(eventRow({ ...form, start: null }, 'imperial', now, { needStart: false }).row).toMatchObject({ start_lat: null, start_lng: null })
    expect(eventRow(form, 'imperial', now).row).toMatchObject({ start_lat: 26.25, start_lng: -81.8 })
  })
  it('round-trips through the form', () => {
    const { row } = eventRow(form, 'imperial', now)
    const back = eventToForm({ title: row.title, kind: row.kind, startsAt: row.starts_at, location: row.location })
    expect(back).toMatchObject({ date: '2026-12-14', time: '07:00', title: 'Hill reps', location: 'Café', details: '', url: '' })
  })
})

describe('rsvpSummary', () => {
  it('names who is going, says You, and skips people it can’t name', () => {
    const event = { rsvps: [{ userId: 'a', status: 'going' }, { userId: 'b', status: 'maybe' }, { userId: 'gone', status: 'going' }] }
    expect(rsvpSummary(event, roster, 'a')).toEqual({ going: ['You'], maybe: ['Sam'], mine: 'going' })
    expect(rsvpSummary({ rsvps: [] }, roster, 'a').mine).toBeNull()
  })
})

describe('eventsByDay', () => {
  it('groups by local start day in order', () => {
    const at = (d, h) => new Date(`${d}T${h}:00`).toISOString()
    const days = eventsByDay([
      { id: 2, startsAt: at('2026-12-15', '18') },
      { id: 1, startsAt: at('2026-12-14', '07') },
      { id: 3, startsAt: at('2026-12-15', '06') },
    ])
    expect(days.map(d => d.date)).toEqual(['2026-12-14', '2026-12-15'])
    expect(days[1].events.map(e => e.id)).toEqual([3, 2])
  })
})

it('labels kinds', () => {
  expect(kindLabel('ride')).toBe('Group ride')
  expect(kindLabel('x')).toBe('Event')
})

describe('tags, intensity and speed (CIQ-270)', () => {
  const now = new Date('2026-12-14T12:00:00')
  const form = { ...emptyEventForm('2026-12-20'), title: 'Airport loop', start: [26.25, -81.8] }
  const row = patch => eventRow({ ...form, ...patch }, 'imperial', now)

  it('saves speeds in metres per second and reads them back', () => {
    const { row: saved } = row({ category: 'B', speedLow: '19', speedHigh: '21' })
    expect(saved).toMatchObject({ category: 'B', speed_min: 8.494, speed_max: 9.388 })
    const event = { speedMin: saved.speed_min, speedMax: saved.speed_max }
    expect(speedWords(event, 'imperial')).toBe('19–21 mph')
    expect(speedWords(event, 'metric')).toBe('30.6–33.8 km/h')
  })

  it('takes A as that speed and up', () => {
    const { row: saved } = row({ category: 'A', speedLow: '23', speedHigh: '25' })
    expect(saved.speed_max).toBeNull()
    expect(speedWords({ speedMin: saved.speed_min, speedMax: null }, 'imperial')).toBe('23+ mph')
  })

  it('wants a whole range for B to D, the right way round', () => {
    expect(row({ category: 'C', speedLow: '17' }).error).toMatch(/range/)
    expect(row({ category: 'C', speedHigh: '17' }).error).toMatch(/slower/)
    expect(row({ category: 'C', speedLow: '19', speedHigh: '17' }).error).toMatch(/wrong way/)
    expect(row({ category: 'C', speedLow: 'fast', speedHigh: '17' }).error).toMatch(/Check/)
    expect(row({ category: 'D' }).row).toMatchObject({ category: 'D', speed_min: null, speed_max: null })
  })

  it('needs a BikeReg link for a race only', () => {
    expect(row({ kind: 'race' }).error).toMatch(/BikeReg/)
    expect(row({ kind: 'race', url: 'https://example.com/bikereg.com/' }).error).toMatch(/BikeReg/)
    expect(row({ kind: 'race', url: 'https://www.bikereg.com/turkey-cross' }).row.kind).toBe('race')
    expect(row({ kind: 'invite' }).row.kind).toBe('invite')
  })

  it('opens an old Social event as a Ride', () => {
    expect(eventToForm({ title: 'Coffee', kind: 'social', startsAt: '2026-12-20T12:00:00Z' }, 'imperial').kind).toBe('invite')
    expect(kindLabel('social')).toBe('Social')
  })
})
