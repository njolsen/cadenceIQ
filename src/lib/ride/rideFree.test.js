import { describe, expect, it } from 'vitest'
import { clampHold, RIDE } from './ride'
import { mergeRuns } from './stepAnalysis'

describe('free ride', () => {
  it('keeps held watts inside the limits', () => {
    expect(clampHold(0)).toBe(RIDE.HOLD_MIN)
    expect(clampHold(5000)).toBe(RIDE.HOLD_MAX)
    expect(clampHold(212)).toBe(210) // to the nearest step
  })
  it('never joins a free ride’s laps into one', () => {
    const lap = { step: { v: 0, dur: 60 }, ridden: 60 }
    expect(mergeRuns([{ ...lap }, { ...lap }])).toHaveLength(2)
  })
})
