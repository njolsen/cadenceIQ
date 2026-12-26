import { describe, expect, it } from 'vitest'
import { phaseKey, planSeason } from './planSeason'
import { plannedLoad } from './raceForecast.js'

const PLAN = {
  id: 'p1', name: 'Unbound', startDate: '2026-12-14', weeksCount: 5, goalRaceId: 'r1',
  phases: [{ name: 'Base 1', startWeek: 1, endWeek: 2 }, { name: 'Build', startWeek: 3, endWeek: 4, focus: 'Over-unders' }, { name: 'Taper', startWeek: 5, endWeek: 5 }],
  weeks: [{ week: 1, tssTarget: 400 }, { week: 3, tssTarget: 520 }],
}
const RACES = [{ id: 'r1', name: 'Unbound', date: '2027-01-17', priority: 'A Race' }, { id: 'r2', name: 'Crit', date: '2026-12-30', priority: 'C Race' }]

describe('the training plan as the season (CIQ-222)', () => {
  it('names phases by their kind', () => {
    expect(['Base 1', 'Build 2', 'Peak', 'Taper', 'Race week', 'Recovery', 'Block 2'].map(phaseKey))
      .toEqual(['base', 'build', 'peak', 'taper', 'race', 'recovery', 'base'])
  })

  it('weeks from the start date with the plan\'s phases, targets and races', () => {
    const s = planSeason({ plan: PLAN, races: RACES })
    expect(s.source).toBe('plan')
    expect(s.weeks.map(w => [w.start, w.label, w.phase, w.blockWeek, w.blockWeeks, w.tss])).toEqual([
      ['2026-12-14', 'Base 1', 'base', 1, 2, 400],
      ['2026-12-21', 'Base 1', 'base', 2, 2, null],
      ['2026-12-28', 'Build', 'build', 1, 2, 520],
      ['2027-01-04', 'Build', 'build', 2, 2, null],
      ['2027-01-11', 'Taper', 'taper', 1, 1, null],
    ])
    expect(s.weeks[2].focus).toBe('Over-unders')
    expect(s.weeks[2].races.map(r => r.name)).toEqual(['Crit'])
    expect(s.blocks.map(b => [b.label, b.weeks])).toEqual([['Base 1', 2], ['Build', 2], ['Taper', 1]])
    expect(s.aRaces.map(r => r.id)).toEqual(['r1'])
  })
})

describe('a planned Rest day in the race forecast', () => {
  it('counts as a planned day off, not a day for the week\'s target', () => {
    const out = plannedLoad({ workouts: { '2026-12-22': [{ type: 'rest', name: 'Rest day' }] }, weeks: [{ start: '2026-12-21', tss: 400 }], day: '2026-12-21', end: '2026-12-23' })
    expect(out['2026-12-22']).toEqual({ tss: 0, source: 'planned' })
    expect(out['2026-12-23'].source).toBe('target')
  })
})
