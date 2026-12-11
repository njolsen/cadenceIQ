import { describe, it, expect } from 'vitest'
import { plannedWorkout, minutesText } from './todayPlan'

const endurance = { id: 'w1', type: 'bike', name: 'Endurance', totalMin: 90, tss: 70, blocks: [{ type: 'warmup', durationMin: 15, ftpPct: 60 }, { type: 'recovery', durationMin: 75, ftpPct: 70 }] }
const intervals = { id: 'w2', type: 'bike', name: '4×8 threshold', totalMin: 60, tss: 75, blocks: [{ type: 'warmup', durationMin: 15, ftpPct: 60 }, { type: 'hard_easy', sets: 4, workMin: 8, restMin: 3, workFtpPct: 100, restFtpPct: 50 }] }

describe('plannedWorkout', () => {
  it('sums time, keeps the planned TSS and lists zones with 5+ minutes', () => {
    expect(plannedWorkout(endurance)).toEqual({ minutes: 90, tss: 70, zones: ['Z2'], kind: 'endurance' })
  })
  it('10+ minutes at threshold makes it hard', () => {
    expect(plannedWorkout(intervals)).toMatchObject({ zones: ['Z1', 'Z2', 'Z4'], kind: 'hard' })
  })
  it('2.5 h or more is long; low IF is easy', () => {
    expect(plannedWorkout({ totalMin: 180, tss: 150 }).kind).toBe('long')
    expect(plannedWorkout({ totalMin: 60, tss: 35 }).kind).toBe('easy') // IF 0.59
  })
  it('a workout with no time has no kind', () => {
    expect(plannedWorkout({ name: 'x' })).toEqual({ minutes: null, tss: null, zones: [], kind: null })
  })
})

describe('minutesText', () => {
  it('hours and minutes, or minutes alone', () => {
    expect([minutesText(45), minutesText(60), minutesText(95)]).toEqual(['45 min', '1h', '1h 35m'])
  })
})
