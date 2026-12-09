import { describe, it, expect } from 'vitest'
import { plannedWorkout, todayPlan, minutesText } from './todayPlan'
import { nextRace } from '../../../lib/races'

const DAY = '2026-12-09'
const endurance = { id: 'w1', type: 'bike', name: 'Endurance', totalMin: 90, tss: 70, blocks: [{ type: 'warmup', durationMin: 15, ftpPct: 60 }, { type: 'recovery', durationMin: 75, ftpPct: 70 }] }
const intervals = { id: 'w2', type: 'bike', name: '4×8 threshold', totalMin: 60, tss: 75, blocks: [{ type: 'warmup', durationMin: 15, ftpPct: 60 }, { type: 'hard_easy', sets: 4, workMin: 8, restMin: 3, workFtpPct: 100, restFtpPct: 50 }] }
const check = (hours, rec = { kind: 'endurance', label: 'Endurance · 60–90 min' }, readiness = 60) => ({ windows: hours ? [{ start: 12, end: 12 + hours, duration: hours }] : [], readiness, rec })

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

describe('todayPlan', () => {
  it('lists the day\'s races first, then calendar items (event items come from the season)', () => {
    const p = todayPlan({
      day: DAY,
      items: [endurance, { id: 'g', type: 'gym', name: 'Gym', duration: 45 }, { id: 'p', type: 'plan', name: 'Travel' }, { id: 'e', type: 'event', name: 'Dup race' }],
      races: [{ id: 'r', name: 'Crit', date: DAY, priority: 'B Race' }],
    })
    expect(p.items.map(i => [i.type, i.name, i.minutes])).toEqual([['race', 'Crit', null], ['bike', 'Endurance', 90], ['gym', 'Gym', 45], ['plan', 'Travel', null]])
  })
  it('without a check, nothing is flagged', () => {
    expect(todayPlan({ day: DAY, items: [intervals] }).items[0].flags).toEqual([])
  })
  it('flags a workout longer than the best free window', () => {
    const p = todayPlan({ day: DAY, items: [endurance], check: check(1) })
    expect(p.items[0].flags).toEqual([{ kind: 'fit', text: "Doesn't fit: 1h 30m planned, longest free window 1h" }])
    expect(p.window).toMatchObject({ duration: 1 })
  })
  it('says so when there is no free window at all', () => {
    expect(todayPlan({ day: DAY, items: [endurance], check: check(0) }).items[0].flags[0].text).toBe('No free window today for 1h 30m')
  })
  it('flags a workout harder than the advice, only once the day is logged', () => {
    const flagged = todayPlan({ day: DAY, items: [intervals], check: check(3) })
    expect(flagged.items[0].flags).toEqual([{ kind: 'hard', text: "Harder than today's readiness supports (advice: Endurance · 60–90 min)" }])
    expect(todayPlan({ day: DAY, items: [intervals], check: check(3, undefined, null) }).items[0].flags).toEqual([])
  })
  it('a workout that fits and matches the advice has no flags', () => {
    expect(todayPlan({ day: DAY, items: [endurance], check: check(3) }).items[0].flags).toEqual([])
  })
  it('counts down to the next race after the day', () => {
    const races = [{ name: 'Old', date: '2026-11-01' }, { name: 'Today', date: DAY }, { name: 'Far', date: '2027-03-01' }, { name: 'Soon', date: '2026-12-20', priority: 'A Race' }]
    expect(todayPlan({ day: DAY, races }).nextRace).toMatchObject({ name: 'Soon', days: 11, priority: 'A Race' })
  })
})

describe('nextRace', () => {
  it('includes a race on the day itself (0 days)', () => {
    expect(nextRace([{ name: 'A', date: DAY }], DAY)).toMatchObject({ name: 'A', days: 0 })
    expect(nextRace([], DAY)).toBeNull()
  })
})

describe('minutesText', () => {
  it.each([[45, '45 min'], [60, '1h'], [95, '1h 35m']])('%s → %s', (m, t) => expect(minutesText(m)).toBe(t))
})
