import { describe, expect, it } from 'vitest'
import { SPEED, advanceSpeed } from './speed'

const settle = (watts, grade, kg, seconds = 600) => advanceSpeed(0, watts, grade, kg, seconds) * 3.6

describe('advanceSpeed', () => {
  it('settles at a road speed for the power, slope and weight', () => {
    const flat = settle(200, 0, 75)
    expect(flat).toBeGreaterThan(33)
    expect(flat).toBeLessThan(38)
    const climb = settle(200, 6, 75)
    expect(climb).toBeGreaterThan(9)
    expect(climb).toBeLessThan(14)
    expect(settle(200, 6, 60)).toBeGreaterThan(climb) // lighter climbs faster
    expect(settle(200, 6, null)).toBeCloseTo(climb, 5) // no weight: the default rider
    expect(settle(100, -10, 75)).toBeGreaterThan(flat)
  })
  it('builds and fades with momentum', () => {
    const one = advanceSpeed(0, 200, 0, 75)
    expect(one).toBeGreaterThan(0)
    expect(one).toBeLessThan(settle(200, 0, 75) / 3.6)
    const coasting = advanceSpeed(10, 0, 0, 75)
    expect(coasting).toBeLessThan(10)
    expect(coasting).toBeGreaterThan(9)
  })
  it('stays sensible: no power from a stop, a wall, a long descent', () => {
    expect(advanceSpeed(0, 0, 0, 75)).toBe(0)
    expect(advanceSpeed(3, 0, 20, 75, 10)).toBe(0)
    expect(advanceSpeed(30, 2000, -10, 75, 600)).toBeLessThanOrEqual(SPEED.MAX)
  })
})
