import { describe, expect, it } from 'vitest'
import { clampHold, hardInterval, RIDE } from './ride'
import { mergeRuns } from './stepAnalysis'

describe('free ride and intervals', () => {
  it('keeps held watts inside the limits', () => {
    expect(clampHold(0)).toBe(RIDE.HOLD_MIN)
    expect(clampHold(5000)).toBe(RIDE.HOLD_MAX)
    expect(clampHold(212)).toBe(210) // to the nearest step
  })
  it('counts the hard intervals', () => {
    const steps = [0.5, 1.08, 0.5, 1.08].map((v, index) => ({ index, v, dur: 60 }))
    expect(hardInterval(steps, steps[3])).toEqual({ n: 2, of: 2 })
    expect(hardInterval(steps, steps[0])).toBeNull()
  })
  it('never joins a free ride’s laps into one', () => {
    const lap = { step: { v: 0, dur: 60 }, ridden: 60 }
    expect(mergeRuns([{ ...lap }, { ...lap }])).toHaveLength(2)
  })
})
