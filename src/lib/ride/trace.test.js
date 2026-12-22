import { describe, expect, it } from 'vitest'
import { lapRows, onTarget, powerLines, segment, viewRange, WINDOW, workGap } from './trace'

const secs = (from, n, seg, power, target = null, hr = 140) => Array.from({ length: n }, (_, i) => ({ t: from + i, seg, power, target, hr }))

describe('ride trace', () => {
  it('sums up the step being ridden, since it last changed', () => {
    const trace = [...secs(0, 10, 0, 100, 100), ...secs(10, 5, 1, 250, 250), ...secs(15, 5, 1, 200, 250)]
    expect(segment(trace, 1)).toEqual({ seconds: 10, avgPower: 225, maxPower: 250, avgHr: 140, inRange: 0.5 })
    expect(segment(trace, 0).seconds).toBe(0)
    expect(segment([], 0)).toMatchObject({ seconds: 0, avgPower: null, inRange: null })
    expect(onTarget(trace)).toBeCloseTo(0.75)
  })
  it('counts work ahead of or behind the plan in kJ', () => {
    expect(workGap(secs(0, 100, 0, 220, 200))).toBeCloseTo(2)
    expect(workGap(secs(0, 100, 0, 150, 200))).toBeCloseTo(-5)
    expect(workGap(secs(0, 100, 0, 150))).toBeNull()
  })
  it('lists laps, newest first', () => {
    expect(lapRows([...secs(0, 60, 0, 150), ...secs(60, 30, 1, 200)])).toEqual([
      { n: 2, seconds: 30, avgPower: 200, avgHr: 140 }, { n: 1, seconds: 60, avgPower: 150, avgHr: 140 },
    ])
  })
  it('shows a window with more ahead than behind, or everything', () => {
    expect(viewRange(1000, 3600, false)).toEqual({ from: 1000 - WINDOW.BACK_S, to: 1000 + WINDOW.AHEAD_S })
    expect(viewRange(10, 3600, false).from).toBe(0)
    expect(viewRange(10, 3600, true)).toEqual({ from: 0, to: 3600 })
  })
  it('draws the power as lines, broken where the ride jumped', () => {
    const trace = [...secs(0, 10, 0, 100), ...secs(50, 10, 1, 200)]
    const lines = powerLines(trace, { from: 0, to: 100 }, { smooth: 1 })
    expect(lines).toHaveLength(2)
    expect(lines[0][0]).toEqual([0, 100])
    expect(lines[1].at(-1)).toEqual([59, 200])
    expect(powerLines(secs(0, 3600, 0, 150), { from: 0, to: 3600 })[0].length).toBeLessThanOrEqual(241)
  })
})
