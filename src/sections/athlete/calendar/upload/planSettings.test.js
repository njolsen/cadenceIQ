import { describe, expect, it } from 'vitest'
import { readPlan } from './planRead'
import { NO_SETTINGS, adjustDraft, cleanPhases, cleanTarget, doubledDays, offBikeCounts, planDays, settingsSummary, startForRace, weekOfDate } from './planSettings'

const HEAD = ['type', 'week', 'day', 'date', 'title', 'sport', 'duration', 'structure', 'key', 'tss', 'notes']
const row = o => HEAD.map(k => o[k] ?? '')
const PLAN = readPlan([HEAD,
  row({ type: 'plan', title: 'Spring build' }),
  row({ type: 'phase', week: '1-2', title: 'Base' }),
  row({ type: 'phase', week: '3-4', title: 'Build' }),
  row({ type: 'week', week: '1', tss: '300' }),
  row({ type: 'week', week: '2', tss: '330' }),
  row({ week: '1', day: 'Tue', title: 'Sweet spot', duration: '1:00', structure: '15m Z2; 2x(10m 90%; 5m Z1); 15m Z2', key: 'yes' }),
  row({ week: '1', day: 'Thu', title: 'Endurance', duration: '1:00', structure: '60m Z2' }),
  row({ week: '1', day: 'Thu', title: 'Strength', sport: 'gym', duration: '0:45' }),
  row({ week: '1', day: 'Sat', title: 'Long ride', duration: '3:00', structure: '3h Z2' }),
  row({ week: '2', day: 'Fri', title: 'Hips', sport: 'mobility', duration: '0:20' }),
  row({ week: '4', day: 'Sun', title: 'Race', duration: '2:00', structure: '2h Z3' }),
])

describe('Plan settings over an uploaded plan', () => {
  it('reads the days and off-bike sessions in the file', () => {
    expect(planDays(PLAN)).toEqual([1, 3, 4, 5, 6])
    expect(offBikeCounts(PLAN)).toEqual({ gym: 1, mobility: 1 })
  })

  it('with no settings, the plan is as read', () => {
    const p = adjustDraft(PLAN, NO_SETTINGS)
    expect(p.name).toBe('Spring build')
    expect(p.sessions).toHaveLength(PLAN.sessions.length)
    expect(p.phases).toBe(PLAN.phases)
    expect(settingsSummary(PLAN, NO_SETTINGS)).toEqual([])
  })

  it('moves every session on a day, keeping its week, and says when two days land on one', () => {
    const settings = { ...NO_SETTINGS, dayMap: { 3: 2 } } // Thu → Wed
    const p = adjustDraft(PLAN, settings)
    expect(p.sessions.filter(s => s.day === 2).map(s => s.title)).toEqual(['Endurance', 'Strength'])
    expect(p.sessions.find(s => s.title === 'Endurance').planWeek).toBe(1)
    expect(PLAN.sessions.find(s => s.title === 'Endurance').day).toBe(3) // the draft itself is unchanged
    expect(doubledDays(PLAN, settings.dayMap)).toEqual([])
    expect(doubledDays(PLAN, { 3: 1 })).toEqual([{ day: 1, from: [1, 3] }])
    expect(settingsSummary(PLAN, settings)).toEqual(['Thu → Wed'])
  })

  it('moves a dated session within its own week', () => {
    const dated = readPlan([HEAD, row({ date: '2027-01-07', title: 'Endurance', duration: '1:00', structure: '60m Z2' })])
    const p = adjustDraft(dated, { ...NO_SETTINGS, dayMap: { 3: 5 } }) // Thu → Sat
    expect(p.sessions[0].date).toBe('2027-01-09')
  })

  it('leaves out strength or mobility', () => {
    const p = adjustDraft(PLAN, { ...NO_SETTINGS, skip: ['gym'] })
    expect(p.sessions.some(s => s.item.type === 'gym')).toBe(false)
    expect(p.sessions.some(s => s.item.type === 'mobility')).toBe(true)
    expect(settingsSummary(PLAN, { ...NO_SETTINGS, skip: ['gym'] })).toEqual(['1 strength session left out'])
  })

  it('renames the plan and changes week targets, blank clearing one', () => {
    const p = adjustDraft(PLAN, { ...NO_SETTINGS, name: '  My spring  ', targets: { 1: null, 3: 360 } })
    expect(p.name).toBe('My spring')
    expect(p.weeks.map(w => [w.week, w.tssTarget])).toEqual([[2, 330], [3, 360]])
    expect(cleanTarget('')).toBe(null)
    expect(cleanTarget('412.4')).toBe(412)
    expect(cleanTarget('abc')).toBe(undefined)
  })

  it('checks phases as typed', () => {
    expect(cleanPhases([{ name: 'Base', startWeek: '1', endWeek: '3' }, { name: 'Peak', startWeek: '4', endWeek: '4' }], 4).phases)
      .toEqual([{ name: 'Base', startWeek: 1, endWeek: 3 }, { name: 'Peak', startWeek: 4, endWeek: 4 }])
    expect(cleanPhases([{ name: 'Base', startWeek: '1', endWeek: '3' }, { name: 'Build', startWeek: '3', endWeek: '4' }], 4).error).toBe('Base and Build share week 3.')
    expect(cleanPhases([{ name: '', startWeek: '2', endWeek: '6' }], 4).error).toBe('Phase: weeks must run from 1 to 4, first week before last.')
  })

  it('lines the last week up with the goal event', () => {
    // 4 weeks, race on Sun 2027-02-28 → week 1 is the week of Mon 2027-02-01.
    const start = startForRace(PLAN, '2027-02-28')
    expect(start).toBe('2027-02-01')
    expect(weekOfDate(start, '2027-02-28')).toBe(4)
    expect(weekOfDate(start, '2027-01-30')).toBe(0)
    expect(startForRace({ ...PLAN, allDated: true }, '2027-02-28')).toBe(null)
  })
})
