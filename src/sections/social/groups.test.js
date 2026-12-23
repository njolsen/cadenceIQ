import { describe, expect, it } from 'vitest'
import {
  cleanCode, cleanGroup, emptyEventForm, eventRow, eventsByDay, eventToForm, inviteLink,
  joinCodeFromSearch, kindLabel, memberName, rsvpSummary, speedWords, teamRaces,
} from './groups'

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

describe('invite codes', () => {
  it('accepts the code with spaces and capitals, or a whole link', () => {
    expect(cleanCode(' 0A1B 2C3D-4E5F ')).toBe('0a1b2c3d4e5f')
    expect(cleanCode('https://cadenceiqcycling.com/social?join=0a1b2c3d4e5f')).toBe('0a1b2c3d4e5f')
    expect(cleanCode('nope')).toBeNull()
    expect(cleanCode('0a1b2c3d4e5')).toBeNull()
  })
  it('builds and reads the link', () => {
    const link = inviteLink('https://x.test', '0a1b2c3d4e5f')
    expect(link).toBe('https://x.test/social?join=0a1b2c3d4e5f')
    expect(joinCodeFromSearch('?join=0A1B2C3D4E5F')).toBe('0a1b2c3d4e5f')
    expect(joinCodeFromSearch('?other=1')).toBeNull()
  })
})

describe('cleanGroup', () => {
  it('needs a name and keeps within limits', () => {
    expect(cleanGroup({ name: '  ' }).error).toMatch(/name/)
    expect(cleanGroup({ name: 'x'.repeat(61) }).error).toMatch(/60/)
    expect(cleanGroup({ name: ' Tuesday crew ', description: ' Hills ' }).group).toEqual({ name: 'Tuesday crew', description: 'Hills' })
  })
})

describe('eventRow', () => {
  const now = new Date('2026-12-13T12:00:00')
  const form = { ...emptyEventForm('2026-12-14'), title: ' Hill reps ', location: 'Café' }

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
  it('round-trips through the form', () => {
    const { row } = eventRow(form, 'imperial', now)
    const back = eventToForm({ title: row.title, kind: row.kind, startsAt: row.starts_at, location: row.location })
    expect(back).toMatchObject({ date: '2026-12-14', time: '07:00', title: 'Hill reps', location: 'Café', details: '', url: '' })
  })
})

describe('rsvpSummary', () => {
  it('names who is going, says You, and skips people no longer in the group', () => {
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

describe('teamRaces', () => {
  it('lists the same race once with everyone going', () => {
    const races = [
      { userId: 'b', name: 'Snake Alley', date: '2027-05-30', priority: 'A' },
      { userId: 'a', name: 'snake alley ', date: '2027-05-30', priority: 'B' },
      { userId: 'a', name: 'Early crit', date: '2027-03-01', priority: 'C' },
      { userId: 'gone', name: 'Hidden', date: '2027-04-01', priority: 'A' },
    ]
    const list = teamRaces(races, roster, 'a')
    expect(list.map(r => r.name)).toEqual(['Early crit', 'Snake Alley'])
    expect(list[1].riders).toEqual(['Sam', 'You'])
  })
})

it('labels kinds', () => {
  expect(kindLabel('ride')).toBe('Group ride')
  expect(kindLabel('x')).toBe('Event')
})

describe('tags, intensity and speed (CIQ-270)', () => {
  const now = new Date('2026-12-14T12:00:00')
  const form = { ...emptyEventForm('2026-12-20'), title: 'Airport loop' }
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
