import { describe, it, expect } from 'vitest'
import { planProgress, planRemoval, sessionTss } from './planProgress'

const plan = {
  id: 'p1', name: 'Build to the Catskills', startDate: '2026-11-30', weeksCount: 8,
  phases: [{ name: 'Base', startWeek: 1, endWeek: 3, focus: 'Aerobic volume' }, { name: 'Build 1', startWeek: 4, endWeek: 6, focus: 'Threshold' }],
  weeks: [{ week: 2, tssTarget: 420 }],
}
const s = (id, name, tss, extra = {}) => ({ id, type: 'bike', name, totalMin: 60, tss, planId: 'p1', ...extra })
const workouts = {
  '2026-12-07': [s('a', 'Endurance', 60)],
  '2026-12-09': [s('b', '3×12 threshold', 85, { keySession: true })],
  '2026-12-13': [s('c', 'Long ride', 180, { keySession: true })],
  '2026-12-15': [s('d', 'VO2 5×4', null, { blocks: [{ type: 'warmup', durationMin: 15, ftpPct: 60 }, { type: 'hard_easy', sets: 5, workMin: 4, restMin: 4, workFtpPct: 115, restFtpPct: 50 }] })],
  '2026-12-16': [{ id: 'x', type: 'bike', name: 'Not from the plan', tss: 50, totalMin: 60 }],
}
const rides = [{ date: '2026-12-06', est_tss: 99 }, { date: '2026-12-07', est_tss: 62 }, { date: '2026-12-09', est_tss: 70 }, { date: '2026-12-11', est_tss: 40 }]

describe('planProgress', () => {
  it('week n of N, the phase, TSS done against the week target, the next key session', () => {
    const p = planProgress({ plan, workouts, rides, day: '2026-12-10' })
    expect(p).toMatchObject({ status: 'active', week: 2, weeksCount: 8, weekStart: '2026-12-07', weekEnd: '2026-12-13', tssDone: 132, tssTarget: 420 })
    expect(p.phase).toMatchObject({ name: 'Base', focus: 'Aerobic volume' })
    expect(p.nextKey).toEqual({ date: '2026-12-13', name: 'Long ride', days: 3 })
  })

  it("without a week target, the week's planned sessions add up to one (blocks scored when TSS is missing)", () => {
    const p = planProgress({ plan, workouts, rides, day: '2026-12-15' })
    expect(p.week).toBe(3)
    expect(p.tssTarget).toBe(sessionTss(workouts['2026-12-15'][0]))
    expect(p.tssTarget).toBeGreaterThan(30)
    expect(p.tssDone).toBe(0)
    expect(p.nextKey).toBeNull()
  })

  it('before the start and after the end', () => {
    expect(planProgress({ plan, workouts, day: '2026-11-27' })).toMatchObject({ status: 'upcoming', week: 1, startsIn: 3, tssDone: 0 })
    expect(planProgress({ plan, workouts, day: '2027-02-01' })).toMatchObject({ status: 'finished', week: 8, phase: null })
  })

  it("today's key session is the next one", () => {
    expect(planProgress({ plan, workouts, day: '2026-12-09' }).nextKey).toMatchObject({ name: '3×12 threshold', days: 0 })
  })
})

describe('planRemoval', () => {
  const p = { id: 'p1' }
  const s = (id, extra = {}) => ({ id, type: 'bike', planId: 'p1', ...extra })
  const workouts = {
    '2026-12-19': [s('a')],
    '2026-12-21': [s('b'), { id: 'mine', type: 'gym' }],
    '2026-12-23': [s('c'), s('d', { type: 'gym' })],
  }
  it('deletes from today when nothing has been ridden today', () => {
    expect(planRemoval({ plan: p, workouts, today: '2026-12-21' })).toEqual({ from: '2026-12-21', upcoming: 3, kept: 1 })
  })
  it("keeps today's session once it has been ridden", () => {
    const activityByDate = { '2026-12-21': [{ id: 'r1', sport: 'cycling' }] }
    expect(planRemoval({ plan: p, workouts, activityByDate, today: '2026-12-21' })).toEqual({ from: '2026-12-22', upcoming: 2, kept: 2 })
  })
  it('counts a ride from the session in the ride view, and only the plan’s own sessions', () => {
    const w = { '2026-12-21': [s('b'), { id: 'x', type: 'bike' }] }
    const activityByDate = { '2026-12-21': [{ id: 'r1', sport: 'cycling', workout_id: 'b' }] }
    expect(planRemoval({ plan: p, workouts: w, activityByDate, today: '2026-12-21' })).toEqual({ from: '2026-12-22', upcoming: 0, kept: 1 })
  })
})
