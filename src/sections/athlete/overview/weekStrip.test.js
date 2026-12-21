import { describe, it, expect } from 'vitest'
import { weekStrip } from './weekStrip'

const DAY = '2026-12-11' // a Friday: Mon 7 – Sun 13
const ride = (date, min, extra = {}) => ({ date, name: `Ride ${date}`, moving_time_s: min * 60, est_tss: min, tss_estimated: false, intensity_factor: 0.7, ...extra })
const bike = (id, name, totalMin, tss) => ({ id, type: 'bike', name, totalMin, tss })

describe('weekStrip', () => {
  const workouts = {
    '2026-12-08': [bike('a', '4×5 VO2', 60, 80)],
    '2026-12-09': [bike('b', 'Endurance', 90, 65)],
    [DAY]: [bike('c', '3×12 threshold', 75, 85), { id: 'g', type: 'gym' }],
    '2026-12-12': [{ id: 'g2', type: 'gym' }],
    '2026-12-13': [bike('d', 'Long ride', 240, 180)],
    '2026-12-15': [bike('e', 'Openers', 60, 50)],
    '2026-12-19': [bike('f', 'Long ride', 210, 160)],
  }
  const rides = [ride('2026-12-08', 60, { intensity_factor: 0.9 }), ride('2026-12-10', 45), ride('2026-12-06', 99)]

  it('Monday to Sunday: sessions from the calendar, done days ticked, missed ones marked, the key session', () => {
    const w = weekStrip({ workouts, rides, day: DAY })
    expect(w.start).toBe('2026-12-07')
    expect(w.days.map(d => d.dow)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(w.days.map(d => d.label)).toEqual(['Rest', '4×5 VO2', 'Endurance', 'Endurance', '3×12 threshold', 'Gym', 'Long ride'])
    const [mon, tue, wed, thu, fri, sat, sun] = w.days
    expect(mon).toMatchObject({ kind: 'rest', done: false, past: true })
    expect(tue).toMatchObject({ planned: true, done: true, missed: false, kind: 'hard', sub: '1h' })
    expect(wed).toMatchObject({ planned: true, done: false, missed: true })
    expect(thu).toMatchObject({ planned: false, done: true, kind: 'endurance', sub: '45 min' }) // ridden, not planned
    expect(fri).toMatchObject({ today: true, kind: 'endurance', done: false, sub: '1h 15m' }) // IF 0.82 without blocks
    expect(sat.kind).toBe('gym')
    expect(sun).toMatchObject({ key: true, sub: '4h' })
    expect(w.days.filter(d => d.key)).toHaveLength(1)
    expect(w).toMatchObject({ planned: true, doneTss: 105, plannedTss: 410 })
    expect(w.nextWeek).toBe('Next week: 2 sessions, 210 planned TSS; the biggest is Long ride (3h 30m).')
  })

  it('shows a PT and mobility day (CIQ-214)', () => {
    const w = weekStrip({ workouts: { '2026-12-12': [{ id: 'm', type: 'mobility', name: 'Hips' }] }, rides: [], day: DAY })
    expect(w.days[5]).toMatchObject({ label: 'Mobility', kind: 'gym' })
  })

  it("today's pick replaces the plan, and its added workout isn't counted as planned", () => {
    const withPick = { ...workouts, [DAY]: [...workouts[DAY], bike('p', '2×12 threshold', 57, 56)] }
    const choice = { option: 'coach', kind: 'hard', label: '2×12 threshold', minutes: 57, workoutId: 'p' }
    const w = weekStrip({ workouts: withPick, rides, day: DAY, choice })
    expect(w.days[4]).toMatchObject({ label: '2×12 threshold', sub: '57 min' })
    expect(w.plannedTss).toBe(410)
  })

  it('no plan: what was ridden, nothing on future days, and the next race', () => {
    const races = [{ id: 'r', name: 'Tour of the Catskills', date: '2026-12-12' }, { id: 'r2', name: 'Later', date: '2027-01-30' }]
    const w = weekStrip({ rides, races, day: DAY })
    expect(w.days.map(d => d.label)).toEqual(['Rest', 'Hard', 'Rest', 'Endurance', null, 'Tour of the Catskills', null]) // today isn't over
    expect(w.days[5]).toMatchObject({ race: true, kind: 'race' })
    expect(w).toMatchObject({ planned: false, plannedTss: null, nextWeek: 'Nothing planned for next week yet.' })
    expect(w.race).toMatchObject({ name: 'Tour of the Catskills', days: 1 })
  })

  it("a plan's key sessions are the week's key sessions", () => {
    const withKeys = { ...workouts, '2026-12-09': [{ ...bike('b', 'Endurance', 90, 65), planId: 'p1', keySession: true }], [DAY]: [{ ...bike('c', '3×12 threshold', 75, 85), planId: 'p1', keySession: true }] }
    const w = weekStrip({ workouts: withKeys, rides, day: DAY })
    expect(w.days.filter(d => d.key).map(d => d.dow)).toEqual(['Wed', 'Fri'])
  })

  // CIQ-141: one target per week, the same one the calendar shows.
  describe('the week\'s target', () => {
    const seasonWeeks = [{ start: '2026-12-07', end: '2026-12-13', label: 'Build', blockWeek: 3, phase: 'build', tss: 495 }]
    const trainingPlan = { startDate: '2026-11-30', weeksCount: 4, weeks: [{ week: 2, tssTarget: 380 }] }

    it('season plan only: its target, labelled with the block, even with nothing planned', () => {
      const w = weekStrip({ rides, day: DAY, seasonWeeks })
      expect(w.target).toEqual({ tss: 495, source: 'season', label: 'Build 3' })
      const planned = weekStrip({ workouts, rides, day: DAY, seasonWeeks })
      expect(planned).toMatchObject({ plannedTss: 410, target: { tss: 495, source: 'season' } })
    })
    it('an uploaded plan\'s week target wins over the season\'s', () => {
      expect(weekStrip({ workouts, rides, day: DAY, seasonWeeks, trainingPlan }).target).toEqual({ tss: 380, source: 'plan', label: 'Plan week 2' })
    })
    it('neither: the planned sessions added up, or nothing', () => {
      expect(weekStrip({ workouts, rides, day: DAY }).target).toEqual({ tss: 410, source: 'planned', label: 'Planned' })
      expect(weekStrip({ rides, day: DAY }).target).toBeNull()
    })
  })
})
