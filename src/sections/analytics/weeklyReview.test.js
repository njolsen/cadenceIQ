import { describe, it, expect } from 'vitest'
import { weekReview, defaultWeek, canReview, weekLabel } from './weeklyReview.js'
import { buildJournal } from './journal'

const ride = (date, tss, extra = {}) => ({ date, moving_time_s: 3600, est_tss: tss, tss_estimated: false, intensity_factor: 0.7, ...extra })
const logged = (date, kind) => ({ date, loggedAt: `${date}T07:00:00`, readiness: { score: 70, rec: { kind, label: kind } } })

describe('weekly review (CIQ-74)', () => {
  it('starts on the last finished week and reviews only finished weeks in the last 8', () => {
    expect(defaultWeek('2026-12-12')).toBe('2026-11-30') // a Saturday → the week before this one
    expect(defaultWeek('2026-12-07')).toBe('2026-11-30') // a Monday
    expect(canReview('2026-11-30', '2026-12-12')).toBe(true)
    expect(canReview('2026-12-07', '2026-12-12')).toBe(false) // still going
    expect(canReview('2026-10-12', '2026-12-12')).toBe(true)
    expect(canReview('2026-10-05', '2026-12-12')).toBe(false)
  })

  it('adds up the week: training, advice followed, recovery, fitness', () => {
    const rides = [
      ride('2026-11-24', 40),                                        // the week before
      ride('2026-11-30', 50),                                        // Mon: endurance
      ride('2026-12-02', 90, { intensity_factor: 0.9 }),             // Wed: hard
      ride('2026-12-05', 140, { moving_time_s: 3 * 3600 }),          // Sat: long
    ]
    const days = [logged('2026-11-30', 'endurance'), logged('2026-12-02', 'easy'), logged('2026-12-04', 'rest')]
    const recoveries = { '2026-11-30': { recovery: 60 }, '2026-12-01': { recovery: 80 } }
    const rows = buildJournal({ days, recoveries, rides, start: '2026-11-20', end: '2026-12-12' })
    const w = weekReview({ rows, rides, start: '2026-11-30', today: '2026-12-12' })

    expect(w).toMatchObject({ start: '2026-11-30', end: '2026-12-06', finished: true, inProgress: false })
    expect(w.days.map(d => d.kind)).toEqual(['endurance', 'rest', 'hard', 'rest', 'rest', 'long', 'rest'])
    expect(w.days.map(d => d.adherence)).toEqual(['followed', null, 'harder', null, 'followed', null, null])
    expect(w.training).toEqual({ count: 3, seconds: 5 * 3600, tss: 280, tssEstimated: false, rideDays: 3, hardDays: 1, prevTss: 40 })
    expect(w.advice).toEqual({ logged: 3, followed: 2, easier: 0, harder: 1, followedPct: 67 })
    expect(w.recovery).toEqual({ avg: 70, days: 2 })
    expect(w.fitness.change).toBeGreaterThan(0)
    expect(w.fitness.ctl).toBeCloseTo(w.fitness.ctlBefore + w.fitness.change, 0)
  })

  it('leaves today and the days ahead out of a week in progress', () => {
    const rides = [ride('2026-12-07', 50), ride('2026-12-09', 60)]
    const days = [logged('2026-12-07', 'endurance'), logged('2026-12-09', 'rest')]
    const rows = buildJournal({ days, rides, start: '2026-12-01', end: '2026-12-09' })
    const w = weekReview({ rows, rides, start: '2026-12-07', today: '2026-12-09' })
    expect(w).toMatchObject({ finished: false, inProgress: true })
    expect(w.advice).toMatchObject({ logged: 1, followed: 1 })
    expect(w.days.filter(d => d.future).map(d => d.date)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
  })

  it('has no fitness without rides, and nothing made up', () => {
    const w = weekReview({ rows: [], rides: [], start: '2026-11-30', today: '2026-12-12' })
    expect(w.fitness).toBeNull()
    expect(w.advice.followedPct).toBeNull()
    expect(w.recovery.avg).toBeNull()
    expect(w.training.tss).toBe(0)
  })

  it('labels a week', () => {
    expect(weekLabel('2026-12-07')).toBe('Dec 7 – 13')
    expect(weekLabel('2026-11-30')).toBe('Nov 30 – Dec 6')
  })
})
