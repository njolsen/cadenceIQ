import { describe, expect, it } from 'vitest'
import { cleanRate, domainOf, fuelBottle, fuelPlan, fuelTotals, labFuelPlan, nextReminderIn, perReminder, rateFromNotes, remindersDue, shouldHave, stepsIntensity } from './fueling'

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
  it('says where the rider should be by now', () => {
    expect(shouldHave(3600, 60)).toBe(60)
    expect(shouldHave(3600, 0)).toBe(0)
    expect(fuelTotals(60, 5400)).toEqual({ rate: 60, target: 90 })
    expect(fuelTotals(0, 5400)).toEqual({ rate: 0, target: 0 })
  })
  it('fills one bottle over a workout, with a line for each dose', () => {
    const b = fuelBottle(1800, 60, 5400)
    expect(b).toMatchObject({ bottle: 1, grams: 90 })
    expect(b.fill).toBeCloseTo(1 / 3)
    expect(b.doses.map(d => Math.round(d * 90))).toEqual([20, 40, 60, 80])
    expect(fuelBottle(9000, 60, 5400).fill).toBe(1)
    expect(fuelBottle(100, 0, 5400)).toBeNull()
  })
  it('fills an hour\'s bottle at a time on a free ride', () => {
    expect(fuelBottle(1800, 60)).toMatchObject({ bottle: 1, fill: 0.5, grams: 60 })
    expect(fuelBottle(5400, 60)).toMatchObject({ bottle: 2, fill: 0.5 })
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

  it('puts watts below LT1, between or above LT2', () => {
    expect([150, 180, 249, 250].map(w => domainOf(w, thr))).toEqual(['below', 'between', 'between', 'above'])
    expect(domainOf(300, { lt1: null, lt2: { watts: 250 } })).toBe('above')
    expect(domainOf(100, { lt1: null, lt2: { watts: 250 } })).toBe('between')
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
})
