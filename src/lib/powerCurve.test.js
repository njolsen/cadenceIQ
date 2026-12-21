import { describe, it, expect } from 'vitest'
import { CURVE, curveRideCount, powerCurve } from './powerCurve'

const today = '2026-12-21'
const rides = [
  { date: '2026-12-20', name: 'Sweet spot', best_efforts: { 5: 700, 60: 400, 300: 300, 1200: 260 } },
  { date: '2026-12-10', name: 'Long ride', best_efforts: { 5: 650, 60: 380, 300: 310, 1200: 250, 3600: 220 } },
  { date: '2026-09-01', name: 'Old', best_efforts: { 5: 1200 } },
  { date: '2026-12-19', name: 'Strava copy' },
]

describe('powerCurve', () => {
  it('takes the best of each duration within the range, with the ride it came from', () => {
    const c = powerCurve(rides, { days: 28, today, weight: 70 })
    expect(c.map(p => p.secs)).toEqual(CURVE.map(p => p.secs))
    expect(c[0]).toMatchObject({ watts: 700, name: 'Sweet spot', wkg: 10 })
    expect(c[2]).toMatchObject({ watts: 310, date: '2026-12-10' })
    expect(c[4]).toMatchObject({ watts: 220, wkg: 3.1 })
    expect(curveRideCount(rides, { days: 28, today })).toBe(2)
  })
  it('a longer range reaches older rides; no weight, no W/kg', () => {
    const c = powerCurve(rides, { days: 365, today })
    expect(c[0].watts).toBe(1200)
    expect(c[0].wkg).toBeNull()
  })
  it('null with nothing to draw; a missing duration is null', () => {
    expect(powerCurve([{ date: today, name: 'x' }], { days: 28, today })).toBeNull()
    expect(powerCurve([], { days: 28, today })).toBeNull()
    const c = powerCurve([{ date: today, best_efforts: { 60: 300 } }], { days: 28, today })
    expect(c[0].watts).toBeNull()
    expect(c[1].watts).toBe(300)
  })
})
