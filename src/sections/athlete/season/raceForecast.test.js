import { describe, it, expect } from 'vitest'
import { addDays } from '../../../lib/pmc'
import { plannedLoad, raceForecasts, forecastText, forecastLine, forecastOff, FORM_BANDS } from './raceForecast.js'

const DAY = '2027-03-01' // a Monday
// 120 days of 60 TSS before DAY: fitness ~57, fatigue ~60.
const history = Array.from({ length: 120 }, (_, i) => ({ date: addDays(DAY, -120 + i), est_tss: 60 }))
const bike = tss => ({ id: `w${tss}`, type: 'bike', name: 'Ride', tss })
const everyDay = (from, n, tss) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(from, i), [bike(tss)]]))
const race = (date, priority = 'A Race') => ({ id: `r-${date}`, name: 'Race', date, priority })

describe('plannedLoad', () => {
  it('counts planned bike sessions, rides today, and rest', () => {
    const workouts = { '2027-03-02': [bike(80), { type: 'gym', name: 'Gym' }], '2027-03-03': [{ type: 'gym' }] }
    const load = plannedLoad({ workouts, rides: [{ date: DAY, est_tss: 40 }], day: DAY, end: '2027-03-03' })
    expect(load).toEqual({
      '2027-03-01': { tss: 40, source: 'ridden' },
      '2027-03-02': { tss: 80, source: 'planned' },
      '2027-03-03': { tss: 0, source: 'rest' },
    })
  })

  it('spreads what is left of a week target over unplanned days', () => {
    // Wednesday; 100 ridden Mon–Tue, 120 planned Thu; target 500 → 280 over Wed, Fri, Sat, Sun.
    const day = '2027-03-03'
    const load = plannedLoad({
      workouts: { '2027-03-04': [bike(120)] }, weeks: [{ start: '2027-03-01', tss: 500 }],
      rides: [{ date: '2027-03-01', est_tss: 60 }, { date: '2027-03-02', est_tss: 40 }], day, end: '2027-03-07',
    })
    expect(load['2027-03-03']).toEqual({ tss: 70, source: 'target' })
    expect(load['2027-03-04']).toEqual({ tss: 120, source: 'planned' })
    expect(load['2027-03-07']).toEqual({ tss: 70, source: 'target' })
  })

  it('gives the days past the end their share of the target', () => {
    const load = plannedLoad({ weeks: [{ start: DAY, tss: 700 }], day: DAY, end: '2027-03-03' })
    expect(load['2027-03-01'].tss).toBe(100)
  })
})

describe('raceForecasts', () => {
  const ten = addDays(DAY, 10)
  it('is on target after a taper', () => {
    const f = raceForecasts({ races: [race(ten)], workouts: everyDay(DAY, 10, 30), rides: history, day: DAY })[`r-${ten}`]
    expect(f).toMatchObject({ status: 'good', days: 10, band: FORM_BANDS['A Race'], coverage: 1, change: null })
    expect(f.tsb).toBeGreaterThanOrEqual(5)
    expect(f.tsb).toBeLessThanOrEqual(25)
    expect(f.ctlNow).toBe(57)
  })

  it('flags too tired and says how much to cut from the last week', () => {
    const f = raceForecasts({ races: [race(ten)], workouts: everyDay(DAY, 10, 120), rides: history, day: DAY })[`r-${ten}`]
    expect(f.status).toBe('fatigued')
    expect(f.tsb).toBeLessThan(5)
    expect(f.change).toMatchObject({ kind: 'cut', days: 7, from: addDays(ten, -7), to: addDays(ten, -1) })
    // Taking that much out of the last week does reach the band.
    const fixed = everyDay(DAY, 10, 120)
    for (let i = 3; i < 10; i++) fixed[addDays(DAY, i)] = [bike(120 - f.change.tss / 7)]
    expect(raceForecasts({ races: [race(ten)], workouts: fixed, rides: history, day: DAY })[`r-${ten}`].tsb).toBeGreaterThanOrEqual(5)
  })

  it('flags too fresh and says how much to add', () => {
    const f = raceForecasts({ races: [race(ten)], workouts: everyDay(DAY, 10, 0), rides: history, day: DAY })[`r-${ten}`]
    expect(f.status).toBe('fresh')
    expect(f.change).toMatchObject({ kind: 'add', from: DAY, to: addDays(ten, -3) })
  })

  it('judges by priority', () => {
    // A rest-heavy run-in is too fresh for a C race but fine for an A race.
    const workouts = everyDay(DAY, 10, 25)
    const out = raceForecasts({ races: [race(ten, 'A Race'), { ...race(ten, 'C Race'), id: 'c' }], workouts, rides: history, day: DAY })
    expect(out[`r-${ten}`].status).toBe('good')
    expect(out.c.status).toBe('fresh')
  })

  it("doesn't judge without rides or with too little planned", () => {
    expect(raceForecasts({ races: [race(ten)], rides: [], day: DAY })[`r-${ten}`]).toMatchObject({ status: 'unknown', reason: 'no-history' })
    const thin = raceForecasts({ races: [race(ten)], workouts: everyDay(DAY, 3, 60), rides: history, day: DAY })[`r-${ten}`]
    expect(thin).toMatchObject({ status: 'unknown', reason: 'thin-plan', coverage: 0.3 })
  })

  it('uses the season plan targets as known load', () => {
    const weeks = [{ start: DAY, tss: 350 }, { start: addDays(DAY, 7), tss: 200 }]
    const f = raceForecasts({ races: [race(ten)], weeks, rides: history, day: DAY })[`r-${ten}`]
    expect(f.coverage).toBe(1)
    expect(f.status).not.toBe('unknown')
  })

  it('leaves past races out', () => {
    expect(raceForecasts({ races: [race('2027-02-01')], rides: history, day: DAY })).toEqual({})
  })
})

describe('forecastText', () => {
  it('words each case', () => {
    expect(forecastText({ status: 'good', tsb: 12, band: [5, 25], priority: 'A Race', ctl: 50, ctlNow: 57 }))
      .toEqual({ headline: 'Form +12, on target', detail: 'Aim for +5 to +25 for an A race. Fitness 50 on race day (-7 from today).' })
    expect(forecastText({ status: 'fatigued', tsb: -12, band: [-10, 15], priority: 'B Race', ctl: 60, ctlNow: 57, change: { kind: 'cut', tss: 90, from: '2027-03-04', to: '2027-03-10' } }).headline)
      .toBe('Form -12, too tired')
    expect(forecastText({ status: 'unknown', reason: 'thin-plan', tsb: 30, coverage: 0.3 }).detail).toMatch(/30% of days/)
  })
})

// CIQ-142: the Overview's short form of the forecast.
describe('forecastLine', () => {
  it('on target, too tired with the cut, too fresh with what to add', () => {
    expect(forecastLine({ status: 'good', tsb: 12, priority: 'A Race' })).toBe('form +12 projected, on target')
    expect(forecastLine({ status: 'fatigued', tsb: -12, band: [-10, 15], priority: 'B Race', change: { kind: 'cut', tss: 90, from: '2027-03-04', to: '2027-03-10' } })).toMatch(/^form -12 projected, too tired: take about 90 TSS out of .+4.+10$/)
    expect(forecastLine({ status: 'fatigued', tsb: -20, priority: 'A Race', change: null })).toBe('form -20 projected, too tired: ease off earlier than the last week')
    expect(forecastLine({ status: 'fresh', tsb: 30, priority: 'A Race', change: { kind: 'add', tss: 60, from: '2027-03-01', to: '2027-03-12' } })).toMatch(/^form \+30 projected, too fresh: about 60 TSS more over .+ would sharpen you$/)
  })
  it('adds nothing for an unknown forecast', () => {
    expect(forecastLine({ status: 'unknown', reason: 'thin-plan', tsb: 30 })).toBeNull()
    expect(forecastLine({ status: 'unknown', reason: 'no-history', tsb: null })).toBeNull()
    expect(forecastLine(null)).toBeNull()
  })
  it('only A and B races off target are worth acting on', () => {
    expect(forecastOff({ status: 'fatigued', tsb: -12, band: [-10, 15], priority: 'B Race', change: { kind: 'cut', tss: 90, from: '2027-03-04', to: '2027-03-10' } })).toBe(true)
    expect(forecastOff({ status: 'fatigued', priority: 'C Race' })).toBe(false)
    expect(forecastOff({ status: 'good', priority: 'A Race' })).toBe(false)
    expect(forecastOff({ status: 'unknown', priority: 'A Race' })).toBe(false)
  })
})
