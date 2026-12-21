import { describe, expect, it } from 'vitest'
import { addDomainSecond, cleanRate, domainOf, domainWhy, fuelPlan, fuelStatus, fuelTotals, LAB_FUEL, labFuelPlan, labReminderGrams, labShouldHave, nextReminderIn, perReminder, rateFromNotes, remindersDue, shouldHave, stepsIntensity } from './fueling'

const steady = (min, v) => [{ dur: min * 60, v }]

describe('fueling', () => {
  it('reads a rate from the plan\'s note', () => {
    expect(rateFromNotes('Fuel 60 g carbs an hour')).toBe(60)
    expect(rateFromNotes('Aim for 60-90g/hr of carbs.')).toBe(75)
    expect(rateFromNotes('80 grams per hour')).toBe(80)
    expect(rateFromNotes('Bring 2 bottles')).toBeNull()
    expect(rateFromNotes('500 g per hour')).toBeNull()
    expect(rateFromNotes(null)).toBeNull()
  })
  it('works out intensity from the steps', () => {
    expect(stepsIntensity(steady(60, 0.65))).toBeCloseTo(0.65)
    expect(stepsIntensity([])).toBe(0)
  })
  it('picks a rate: plan note, else by length and intensity', () => {
    expect(fuelPlan({ notes: 'Fuel 70 g carbs an hour' }, steady(45, 0.6), 45 * 60)).toMatchObject({ rate: 70, source: 'plan' })
    expect(fuelPlan({}, steady(45, 0.6), 45 * 60)).toMatchObject({ rate: 0, source: 'none' })
    expect(fuelPlan({}, steady(75, 0.65), 75 * 60).rate).toBe(30)
    expect(fuelPlan({}, steady(75, 0.85), 75 * 60).rate).toBe(45)
    expect(fuelPlan({}, steady(120, 0.65), 120 * 60)).toMatchObject({ rate: 60, reason: '2 h: about 60 g an hour' })
    expect(fuelPlan({}, steady(180, 0.65), 180 * 60).rate).toBe(75)
    expect(fuelPlan({}, steady(180, 0.82), 180 * 60).rate).toBe(90)
  })
  it('times the reminders', () => {
    expect(perReminder(60)).toBe(20)
    expect(perReminder(75)).toBe(25)
    expect(perReminder(30)).toBe(10)
    expect(remindersDue(19 * 60, 60)).toBe(0)
    expect(remindersDue(20 * 60, 60)).toBe(1)
    expect(remindersDue(41 * 60, 60)).toBe(2)
    expect(remindersDue(3000, 0)).toBe(0)
    expect(nextReminderIn(0, 60)).toBe(1200)
    expect(nextReminderIn(1300, 60)).toBe(1100)
    expect(nextReminderIn(100, 0)).toBeNull()
  })
  it('says how the rider is keeping up', () => {
    expect(shouldHave(3600, 60)).toBe(60)
    expect(fuelStatus(0, 600, 60)).toBeNull()
    expect(fuelStatus(20, 1200, 60)).toBe('on track')
    expect(fuelStatus(0, 1800, 60)).toBe('behind')
    expect(fuelStatus(60, 1800, 60)).toBe('ahead')
    expect(fuelTotals({ rate: 60, eaten: 40 }, 5400)).toEqual({ rate: 60, eaten: 40, target: 90 })
  })
  it('cleans a typed rate', () => {
    expect(cleanRate('45')).toBe(45)
    expect(cleanRate('0')).toBe(0)
    expect(cleanRate('200')).toBeNull()
    expect(cleanRate('')).toBeNull()
  })
})

describe('fueling from the lab test (CIQ-217)', () => {
  const thr = { lt1: { watts: 180, hr: 140 }, lt2: { watts: 250, hr: 165 }, date: '2026-12-01' }

  it('puts a moment below LT1, between or above LT2, by power first, then heart rate', () => {
    expect(domainOf({ power: 150 }, thr)).toBe('below')
    expect(domainOf({ power: 180 }, thr)).toBe('between')
    expect(domainOf({ power: 249 }, thr)).toBe('between')
    expect(domainOf({ power: 250 }, thr)).toBe('above')
    expect(domainOf({ power: null, hr: 130 }, thr)).toBe('below')
    expect(domainOf({ power: 0, hr: 170 }, thr)).toBe('above')
    expect(domainOf({ power: 200 }, null)).toBeNull()
    expect(domainOf({}, thr)).toBeNull()
    expect(domainOf({ power: 300 }, { lt1: null, lt2: { watts: 250 } })).toBe('above')
    expect(domainOf({ power: 100 }, { lt1: null, lt2: { watts: 250 } })).toBe('between')
  })

  it('adds up grams from the time in each band', () => {
    let secs = {}
    for (let i = 0; i < 3600; i++) secs = addDomainSecond(secs, 'below')
    expect(labShouldHave(secs)).toBe(LAB_FUEL.below)
    expect(labShouldHave({ below: 1800, between: 1800, above: 0 })).toBe((LAB_FUEL.below + LAB_FUEL.between) / 2)
    expect(labShouldHave({ above: 1200 })).toBe(LAB_FUEL.above / 3)
    expect(addDomainSecond({ below: 2 }, null)).toEqual({ below: 2, between: 0, above: 0 })
  })

  it('plans a workout from its steps against the test', () => {
    const steps = [{ dur: 3600, v: 0.6 }, { dur: 1800, v: 0.9 }, { dur: 1800, v: 1.1 }] // ftp 250: 150, 225, 275 W
    const plan = labFuelPlan(steps, 250, thr, 7200)
    expect(plan.source).toBe('lab')
    expect(plan.rate).toBe(55) // (30 × 1 h + 60 × 0.5 h + 90 × 0.5 h) / 2 h = 52.5 → 55
    expect(labFuelPlan(steps, 250, thr, 1800)).toMatchObject({ rate: 0, source: 'none' })
    expect(labFuelPlan(steps, null, thr, 7200)).toBeNull()
    expect(labFuelPlan(steps, 250, null, 7200)).toBeNull()
  })

  it('says why and how much to take', () => {
    expect(domainWhy({ below: 1920, between: 840, above: 30 })).toBe('32 min below LT1 · 14 min between LT1 and LT2')
    expect(labReminderGrams({ between: 1200 }, 0)).toBe(20)
    expect(labReminderGrams({ between: 1200 }, 20)).toBe(5)
    expect(labReminderGrams({ above: 7200 }, 0)).toBe(2 * perReminder(LAB_FUEL.above))
  })
})
