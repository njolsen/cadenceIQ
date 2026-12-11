import { describe, it, expect } from 'vitest'
import { recap, weekStart, recapRange, formLabel } from './recap'

// 2026-12-09 is a Wednesday: this week = Mon 7 – Wed 9, the same days last week = Mon 30 Nov – Wed 2 Dec.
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
  it('loads from Monday of last week', () => {
    expect(recapRange(DAY)).toEqual({ start: '2026-11-30', end: DAY })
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
    expect(r.yesterday.rides).toEqual([{ name: 'Ride 2026-12-08', seconds: 7200, tss: 120, tssEstimated: false, kind: 'endurance', intensityFactor: 0.7, np: null, hr: null }])
    expect(r.yesterday.line).toBe('2h 00m and 120 TSS, endurance, as advised; recovery 64% this morning.')
  })
  it('says when the ride was harder than advised', () => {
    const r = recap({ day: DAY, rides: [ride('2026-12-08', 60, { intensity_factor: 0.9 })], days: [logged('2026-12-08', 'rest', 'Rest day')] })
    expect(r.yesterday.adherence).toBe('harder')
    expect(r.yesterday.line).toBe('1h 00m and 60 TSS, hard, harder than advised (Rest day).')
  })
  it('compares with the option picked yesterday when there was one', () => {
    const day = { ...logged('2026-12-08', 'endurance', 'Endurance · 2h'), choice: { option: 'conservative', kind: 'easy', label: 'Easy spin' } }
    const r = recap({ day: DAY, rides: [ride('2026-12-08', 120)], days: [day] })
    expect(r.yesterday).toMatchObject({ advice: 'Easy spin', picked: 'conservative', adherence: 'harder' })
    expect(r.yesterday.line).toBe('2h 00m and 120 TSS, endurance, harder than your pick (Easy spin).')
  })
  it('a day without rides is a rest day; unlogged means no advice to compare', () => {
    const r = recap({ day: DAY, rides: [] })
    expect(r.yesterday).toMatchObject({ rides: [], advice: null, adherence: null, recovery: null })
    expect(r.yesterday.line).toBe('Rest day.')
  })
  it('for an earlier day, says "the next morning"', () => {
    const r = recap({ day: DAY, isToday: false, recoveries: { [DAY]: { recovery: 64 } } })
    expect(r.yesterday.line).toBe('Rest day; recovery 64% the next morning.')
  })
  it('uses live Whoop values for the shown day when none are saved yet', () => {
    const r = recap({ day: DAY, liveRecovery: { recovery: 81, sleep: 8.1 } })
    expect(r.yesterday).toMatchObject({ recovery: 81, sleep: 8.1 })
  })
})

describe('recap: this week', () => {
  const rides = [
    ride('2026-11-30', 60), ride('2026-12-02', 60), // last week, same weekdays: 120 TSS
    ride('2026-12-04', 300),                        // last week, Friday: outside the comparison
    ride('2026-12-07', 90), ride('2026-12-09', 60), // this week: 150 TSS, 2.5 h
  ]
  it('compares the week so far with the same weekdays last week', () => {
    const { week } = recap({ day: DAY, rides })
    expect(week).toMatchObject({ start: '2026-12-07', daysIn: 3, tssChangePct: 25 })
    expect(week.now).toMatchObject({ seconds: 9000, tss: 150, rides: 2 })
    expect(week.last).toMatchObject({ seconds: 7200, tss: 120, rides: 2 })
  })
  it('reports fitness and form now and their change since Monday (lib/pmc.js)', () => {
    const { week } = recap({ day: DAY, rides })
    expect(week.ctl).toBeGreaterThan(0)
    expect(week.ctlChange).toBeGreaterThan(0)
    expect(typeof week.tsb).toBe('number')
    expect(week.line).toMatch(/^2\.5 h and 150 TSS so far, 25% more load than last week; form -?\d+, (fresh|balanced|carrying fatigue|deep fatigue)\.$/)
  })
  it('counts advice followed on logged days before the shown day', () => {
    const { week } = recap({
      day: DAY, rides,
      days: [logged('2026-12-07', 'endurance'), logged('2026-12-08', 'endurance'), logged(DAY, 'rest')],
    })
    expect(week).toMatchObject({ logged: 2, followed: 1 }) // Mon followed, Tue rested (easier), today left out
  })
  it('averages Whoop recovery this week and over the same days last week', () => {
    const { week } = recap({ day: DAY, recoveries: { '2026-12-07': { recovery: 50 }, '2026-12-08': { recovery: 70 }, '2026-12-01': { recovery: 80 }, '2026-12-05': { recovery: 10 } } })
    expect(week.recovery).toEqual({ now: 60, last: 80 })
  })
  it('says so when there are no rides yet', () => {
    const { week } = recap({ day: DAY, rides: [ride('2026-12-01', 60)] })
    expect(week.now.rides).toBe(0)
    expect(week.line).toMatch(/^No rides yet this week\. Form -?\d+, \w/)
  })
  it('no rides at all: no fitness, and no form in the line', () => {
    const { week } = recap({ day: DAY })
    expect(week).toMatchObject({ ctl: null, tsb: null, tssChangePct: null })
    expect(week.line).toBe('No rides yet this week.')
  })
})
