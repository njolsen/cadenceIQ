import { describe, it, expect } from 'vitest'
import { nextSeasonDue, proposeNextSeason, pickSeason } from './nextSeason'

const season = { id: 's1', start: '2026-01-05', end: '2026-12-31', plan: { weeklyTss: 400, buildWeeks: 6, peakWeeks: 2, taperWeeks: 1, overrides: { '2026-06-01': 300 } } }

describe('nextSeasonDue', () => {
  it('offers from 4 weeks before the end, and after it', () => {
    expect(nextSeasonDue(season, '2026-12-02')).toBe(false)
    expect(nextSeasonDue(season, '2026-12-03')).toBe(true)
    expect(nextSeasonDue(season, '2027-02-01')).toBe(true)
  })
  it('waits until the season\'s last A race is behind', () => {
    const races = [{ date: '2026-12-20', priority: 'A Race' }, { date: '2026-12-10', priority: 'B Race' }]
    expect(nextSeasonDue(season, '2026-12-14', races)).toBe(false)
    expect(nextSeasonDue(season, '2026-12-21', races)).toBe(true)
    expect(nextSeasonDue(season, '2026-12-14', [{ date: '2027-03-01', priority: 'A Race' }])).toBe(true) // next season's
  })
  it('needs a season with dates', () => {
    expect(nextSeasonDue(null, '2026-12-20')).toBe(false)
    expect(nextSeasonDue({ start: '2026-01-01' }, '2026-12-20')).toBe(false)
  })
})

describe('proposeNextSeason', () => {
  const races = [
    { id: 'r1', name: 'Old', date: '2026-09-01' },
    { id: 'r3', name: 'Later', date: '2027-05-01' },
    { id: 'r2', name: 'Opener', date: '2027-03-01' },
  ]
  it('starts the day after, runs the same length, and lists races after the old end', () => {
    const p = proposeNextSeason(season, races, 450)
    expect(p.start).toBe('2027-01-01')
    expect(p.end).toBe('2027-12-27') // 361 days, like Jan 5 – Dec 31
    expect(p.races.map(r => r.id)).toEqual(['r2', 'r3'])
  })
  it('carries the block lengths, refreshes the usual week and drops week edits', () => {
    expect(proposeNextSeason(season, [], 450)).toMatchObject({ plan: { weeklyTss: 450, buildWeeks: 6, peakWeeks: 2, taperWeeks: 1 }, usualFrom: 'rides' })
    expect(proposeNextSeason(season, [], 450).plan.overrides).toBeUndefined()
  })
  it('keeps the old usual week without enough rides, and none when there was none', () => {
    expect(proposeNextSeason(season, [], null)).toMatchObject({ plan: { weeklyTss: 400 }, usualFrom: 'old' })
    expect(proposeNextSeason({ start: '2026-01-01', end: '2026-06-30', plan: {} }, [], null)).toMatchObject({ plan: {}, usualFrom: null, start: '2026-07-01', end: '2026-12-28' })
  })
  it('keeps the number of days across a leap year', () => {
    expect(proposeNextSeason({ start: '2027-03-01', end: '2028-02-29' }, [], null)).toMatchObject({ start: '2028-03-01', end: '2029-03-01' }) // 366 days again
  })
  it('is null without a season', () => {
    expect(proposeNextSeason(null, races, 400)).toBeNull()
  })
})

describe('pickSeason', () => {
  const old = { id: 'old', start: '2026-01-05', end: '2026-12-31' }
  const next = { id: 'next', start: '2027-01-01', end: '2027-12-27' }
  it('shows a next season set up before the old one ends, with the old one as past', () => {
    expect(pickSeason([next, old], '2026-12-14')).toEqual({ shown: next, past: [old] })
  })
  it('shows the season that includes today', () => {
    expect(pickSeason([old], '2026-06-01')).toEqual({ shown: old, past: [] })
  })
  it('shows the latest when none has started', () => {
    expect(pickSeason([{ id: 'far', start: '2030-01-01', end: '2030-12-31' }], '2026-06-01').shown.id).toBe('far')
    expect(pickSeason([], '2026-06-01')).toEqual({ shown: null, past: [] })
  })
})
