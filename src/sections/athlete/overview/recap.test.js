import { describe, it, expect } from 'vitest'
import { recap, weekStart, recapRange, formLabel } from './recap'

// 2026-12-09 is a Wednesday.
const DAY = '2026-12-09'
const ride = (date, min, extra = {}) => ({ date, name: `Ride ${date}`, moving_time_s: min * 60, est_tss: min, tss_estimated: false, intensity_factor: 0.7, ...extra })
const logged = (date, kind, label = kind) => ({
  date, wake: '06:00', bed: '22:00', blocks: [], stress: 'none', injury: 'none', loggedAt: `${date}T07:00:00Z`,
  readiness: { score: 70, partial: false, recovery: 70, external: 70, availHours: 16, rec: { kind, label } },
})

describe('weekStart / recapRange', () => {
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-09')).toBe('2026-12-07')
    expect(weekStart('2026-12-07')).toBe('2026-12-07')
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // Sunday belongs to the week before
  })
  it('loads the day before and the day', () => {
    expect(recapRange(DAY)).toEqual({ start: '2026-12-08', end: DAY })
  })
})

describe('formLabel', () => {
  it.each([[-35, 'deep fatigue'], [-12, 'carrying fatigue'], [0, 'balanced'], [8, 'fresh'], [null, null]])('%s → %s', (tsb, label) => {
    expect(formLabel(tsb)).toBe(label)
  })
})

describe('recap: yesterday', () => {
  it('lists the rides, the advice and how it was followed, and this morning\'s recovery', () => {
    const r = recap({
      day: DAY,
      rides: [ride('2026-12-08', 120)],
      days: [logged('2026-12-08', 'endurance', 'Endurance · 2h')],
      recoveries: { [DAY]: { recovery: 64, sleep: 7.2 } },
    })
    expect(r.yesterday).toMatchObject({ date: '2026-12-08', advice: 'Endurance · 2h', adherence: 'followed', recovery: 64, sleep: 7.2 })
    expect(r.yesterday.rides).toEqual([{ name: 'Ride 2026-12-08', seconds: 7200, tss: 120, tssEstimated: false, kind: 'endurance', intensityFactor: 0.7, np: null, hr: null, garmin: null }])
  })
  it('says when the ride was harder than advised', () => {
    const r = recap({ day: DAY, rides: [ride('2026-12-08', 60, { intensity_factor: 0.9 })], days: [logged('2026-12-08', 'rest', 'Rest day')] })
    expect(r.yesterday.adherence).toBe('harder')
  })
  it('compares with the option picked yesterday when there was one', () => {
    const day = { ...logged('2026-12-08', 'endurance', 'Endurance · 2h'), choice: { option: 'conservative', kind: 'easy', label: 'Easy spin' } }
    const r = recap({ day: DAY, rides: [ride('2026-12-08', 120)], days: [day] })
    expect(r.yesterday).toMatchObject({ advice: 'Easy spin', picked: 'conservative', adherence: 'harder' })
  })
  it('a day without rides is a rest day; unlogged means no advice to compare', () => {
    const r = recap({ day: DAY, rides: [] })
    expect(r.yesterday).toMatchObject({ rides: [], advice: null, adherence: null, recovery: null })
  })
  it('uses live Whoop values for the shown day when none are saved yet', () => {
    const r = recap({ day: DAY, liveRecovery: { recovery: 81, sleep: 8.1 } })
    expect(r.yesterday).toMatchObject({ recovery: 81, sleep: 8.1 })
  })
})
