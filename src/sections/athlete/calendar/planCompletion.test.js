import { describe, it, expect } from 'vitest'
import { planCompletion, ridesFor, completionText, dayPlan } from './planCompletion.js'

const plan = { id: 'w1', type: 'bike', name: '2hr Endurance', tss: 79, blocks: [{ type: 'recovery', durationMin: 120, ftpPct: 65 }] }
const ride = (tss, mins, extra = {}) => ({ sport: 'cycling', est_tss: tss, moving_time_s: mins * 60, ...extra })

describe('planCompletion', () => {
  it('is to plan from 85% of the planned TSS', () => {
    const c = planCompletion(plan, { dayRides: [ride(78, 122)], dayWorkouts: [plan] })
    expect(c).toMatchObject({ level: 'plan', by: 'tss', done: 78, planned: 79 })
    expect(completionText(c)).toBe('Rode 78 of 79 planned TSS: 99% of plan.')
    expect(planCompletion(plan, { dayRides: [ride(68, 100)], dayWorkouts: [plan] }).level).toBe('plan') // 86%
  })

  it('is partly from 55% to 85%, off plan below, and far too much reads as longer than plan', () => {
    expect(planCompletion(plan, { dayRides: [ride(50, 70)], dayWorkouts: [plan] }).level).toBe('some')  // 63%
    expect(planCompletion(plan, { dayRides: [ride(30, 40)], dayWorkouts: [plan] }).level).toBe('off')   // 38%
    expect(planCompletion(plan, { dayRides: [ride(110, 170)], dayWorkouts: [plan] }).level).toBe('some') // 139%: 39% over
    expect(planCompletion(plan, { dayRides: [ride(160, 240)], dayWorkouts: [plan] }).level).toBe('more') // far over: longer than plan, not off plan
  })

  it('uses time when there is no TSS', () => {
    const c = planCompletion({ ...plan, tss: null }, { dayRides: [ride(0, 110)], dayWorkouts: [plan] })
    expect(c).toMatchObject({ by: 'time', done: 110, planned: 120, level: 'plan' })
  })

  it('says missed only for a past day with nothing ridden', () => {
    expect(planCompletion(plan, { dayWorkouts: [plan], past: true }).level).toBe('missed')
    expect(planCompletion(plan, { dayWorkouts: [plan] })).toBeNull()
    expect(planCompletion({ ...plan, type: 'gym' }, { dayRides: [ride(50, 60)], past: true })).toBeNull()
  })
})

describe('ridesFor', () => {
  const other = { id: 'w2', type: 'bike', tss: 40 }
  it('takes the rides ridden from the workout first', () => {
    const mine = ride(40, 60, { workout_id: 'w2' })
    expect(ridesFor(other, [ride(78, 120), mine], [plan, other])).toEqual([mine])
  })
  it('takes the day\'s cycling rides only when it is the one planned bike workout', () => {
    expect(ridesFor(plan, [ride(78, 120), { sport: 'running', est_tss: 30 }], [plan])).toHaveLength(1)
    expect(ridesFor(plan, [ride(78, 120)], [plan, other])).toEqual([])
    expect(ridesFor(plan, [ride(40, 60, { workout_id: 'w2' })], [plan])).toEqual([])
  })
})

describe('dayPlan', () => {
  it('folds the ride into its planned workout, so the day shows one item', () => {
    const r = ride(78, 120)
    const run = { sport: 'running', est_tss: 20, moving_time_s: 1800 }
    const day = dayPlan([plan, { id: 'g', type: 'gym' }], [r, run])
    expect(day.done.w1).toMatchObject({ completion: { level: 'plan' }, rides: [r] })
    expect(day.done.g).toBeUndefined()
    expect(day.loose).toEqual([run])
  })
  it('keeps every ride loose when nothing is planned, and marks a missed plan', () => {
    const r = ride(50, 60)
    expect(dayPlan([], [r]).loose).toEqual([r])
    expect(dayPlan([plan], [], { past: true }).done.w1).toMatchObject({ completion: { level: 'missed' }, rides: [] })
  })
})
