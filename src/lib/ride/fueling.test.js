import { describe, expect, it } from 'vitest'
import { cleanRate, fuelPlan, fuelStatus, fuelTotals, nextReminderIn, perReminder, rateFromNotes, remindersDue, shouldHave, stepsIntensity } from './fueling'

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
