import { describe, expect, it } from 'vitest'
import { planWeekOf, weekTarget } from './weekTarget'

const seasonWeeks = [
  { start: '2026-12-14', end: '2026-12-20', label: 'Build', blockWeek: 3, phase: 'build', tss: 495 },
  { start: '2026-12-21', end: '2026-12-27', label: 'Race week', blockWeek: 1, phase: 'race', tss: 250 },
  { start: '2026-12-28', end: '2027-01-03', label: 'Recovery', blockWeek: 1, phase: 'recovery', tss: null },
]
const plan = { startDate: '2026-12-14', weeksCount: 2, weeks: [{ week: 1, tssTarget: 420 }, { week: 2, tssTarget: null }] }

describe('weekTarget (CIQ-141)', () => {
  it('uses the season plan when there is no uploaded plan', () => {
    expect(weekTarget({ monday: '2026-12-14', seasonWeeks, plannedTss: 300 })).toEqual({ tss: 495, source: 'season', label: 'Build 3' })
    expect(weekTarget({ monday: '2026-12-21', seasonWeeks }).label).toBe('Race week')
  })
  it('lets an uploaded plan\'s week target win over the season\'s', () => {
    expect(weekTarget({ monday: '2026-12-14', seasonWeeks, trainingPlan: plan })).toEqual({ tss: 420, source: 'plan', label: 'Plan week 1' })
  })
  it('falls back to the season, then the planned sessions, when the plan week has no target', () => {
    expect(weekTarget({ monday: '2026-12-21', seasonWeeks, trainingPlan: plan }).source).toBe('season')
    expect(weekTarget({ monday: '2026-12-28', seasonWeeks, trainingPlan: plan, plannedTss: 180.4 })).toEqual({ tss: 180, source: 'planned', label: 'Planned' })
  })
  it('is null with neither a plan, a season target nor planned sessions', () => {
    expect(weekTarget({ monday: '2027-02-01', seasonWeeks, trainingPlan: plan })).toBeNull()
    expect(weekTarget({ monday: '2026-12-14' })).toBeNull()
  })
  it('lines a mid-week plan start up with the week most of it falls in', () => {
    const p = { startDate: '2026-12-16', weeksCount: 3 } // a Wednesday
    expect(planWeekOf(p, '2026-12-14')).toBe(1)
    expect(planWeekOf(p, '2026-12-21')).toBe(2)
    expect(planWeekOf(p, '2026-12-07')).toBeNull()
    expect(planWeekOf(p, '2027-01-04')).toBe(null)
    expect(planWeekOf({ startDate: '2026-12-18', weeksCount: 2 }, '2026-12-14')).toBeNull() // starts Friday: week 1 is the next
  })
})
