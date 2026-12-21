import { describe, it, expect } from 'vitest'
import { monthsAround, itemMinutes, dayMinutes, shortMinutes } from './calendarData'

describe('the calendar\u2019s months (CIQ-134)', () => {
  it('runs 12 months either side of today\u2019s month and moves with today', () => {
    const dec = monthsAround('2026-12-31')
    expect(dec).toHaveLength(25)
    expect(dec[0]).toEqual({ year: 2025, month: 11, key: '2025-11' })
    expect(dec[12]).toEqual({ year: 2026, month: 11, key: '2026-11' })
    const jan = monthsAround('2027-01-01')
    expect(jan[12]).toEqual({ year: 2027, month: 0, key: '2027-0' })
    expect(jan.at(-1)).toEqual({ year: 2028, month: 0, key: '2028-0' })
  })
})

describe('time on the calendar', () => {
  const ride = { id: 'w1', type: 'bike', totalMin: 90 }
  const gym = { id: 'w2', type: 'gym', duration: 45 }
  it('gives each planned item its minutes', () => {
    expect(itemMinutes(ride)).toBe(90)
    expect(itemMinutes({ type: 'bike', blocks: [{ type: 'steady', durationMin: 60, ftpPct: 65 }] })).toBe(60)
    expect(itemMinutes(gym)).toBe(45)
    expect(itemMinutes({ type: 'mobility', duration: 20 })).toBe(20)
    expect(itemMinutes({ type: 'rest' })).toBeNull()
    expect(itemMinutes({ type: 'event' })).toBeNull()
  })
  it('adds rides and the planned items not yet ridden', () => {
    expect(dayMinutes([], [ride, gym])).toBe(135)
    expect(dayMinutes([{ moving_time_s: 5400 }], [ride, gym], ['w1'])).toBe(135)
    expect(dayMinutes([{ moving_time_s: 1800 }], [], [])).toBe(30)
    expect(dayMinutes()).toBe(0)
  })
  it('counts only what was done on a past day', () => {
    expect(dayMinutes([], [ride, gym], [], { past: true })).toBe(0)
    expect(dayMinutes([{ moving_time_s: 3600 }], [ride, { ...gym, done: true }], [], { past: true })).toBe(105)
  })
  it('writes minutes short', () => {
    expect(shortMinutes(45)).toBe('45m')
    expect(shortMinutes(90)).toBe('1h 30m')
    expect(shortMinutes(120)).toBe('2h')
    expect(shortMinutes(0)).toBe('')
  })
})
