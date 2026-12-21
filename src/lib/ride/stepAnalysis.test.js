import { describe, it, expect } from 'vitest'
import { STEP_RANGE, mergeRuns, rideInRange, stepResults } from './stepAnalysis'

const sec = (n, x) => Array.from({ length: n }, () => ({ ...x }))
const steps = [{ dur: 60, v: 0.5 }, { dur: 120, v: 1.0 }, { dur: 60, v: 0.5 }]

describe('stepResults', () => {
  it('reads recorded steps and targets: average, in range, state', () => {
    const samples = [
      ...sec(60, { step: 0, target: 125, power: 125 }),
      ...sec(60, { step: 1, target: 250, power: 250 }),   // in range
      ...sec(60, { step: 1, target: 250, power: 200 }),   // 50 W under: out
      ...sec(30, { step: 2, target: 125, power: 130 }),   // cut short
    ]
    const r = stepResults({ samples, steps, ftp: 250 })
    expect(r.approximate).toBe(false)
    expect(r.steps[0]).toMatchObject({ planned: 60, ridden: 60, target: 125, avgPower: 125, inRange: 1, state: 'done' })
    expect(r.steps[1]).toMatchObject({ ridden: 120, target: 250, avgPower: 225, inRange: 0.5, state: 'done' })
    expect(r.steps[2]).toMatchObject({ ridden: 30, state: 'short' })
    expect(rideInRange(r)).toBeCloseTo((60 + 60 + 30) / 210)
  })
  it('a skipped step has nothing ridden; a step ridden again after Back counts once', () => {
    const samples = [...sec(60, { step: 0, target: 100, power: 100 }), ...sec(30, { step: 1, target: 200, power: 200 }), ...sec(30, { step: 0, target: 100, power: 100 }), ...sec(60, { step: 2, target: 100, power: 100 })]
    const r = stepResults({ samples, steps, ftp: 200 })
    expect(r.steps[0].ridden).toBe(90)
    expect(r.steps[1]).toMatchObject({ ridden: 30, state: 'short' })
    const skipped = stepResults({ samples: sec(60, { step: 0, target: 100, power: 100 }), steps, ftp: 200 })
    expect(skipped.steps[1]).toMatchObject({ ridden: 0, state: 'skipped', avgPower: null, inRange: null })
  })
  it('the range is ±5% or ±10 W, whichever is wider', () => {
    expect(STEP_RANGE.SHARE).toBe(0.05)
    const at = (target, power) => stepResults({ samples: sec(10, { step: 0, target, power }), steps: [{ dur: 10, v: 1 }] }).steps[0].inRange
    expect(at(100, 109)).toBe(1)   // 10 W
    expect(at(100, 111)).toBe(0)
    expect(at(400, 419)).toBe(1)   // 5% = 20 W
    expect(at(400, 421)).toBe(0)
  })
  it('an older ride: seconds matched to the planned blocks in order, at the FTP given', () => {
    const blocks = [{ type: 'steady', durationMin: 2, ftpPct: 60 }]
    const r = stepResults({ samples: sec(120, { power: 150 }), blocks, ftp: 250 })
    expect(r.approximate).toBe(true)
    expect(r.steps[0]).toMatchObject({ planned: 120, ridden: 120, target: 150, avgPower: 150, inRange: 1, state: 'done' })
  })
  it('no targets without FTP; null with no steps', () => {
    const r = stepResults({ samples: sec(60, { power: 150 }), steps: [{ dur: 60, v: 0.6 }] })
    expect(r.steps[0]).toMatchObject({ target: null, inRange: null, avgPower: 150 })
    expect(rideInRange(r)).toBeNull()
    expect(stepResults({ samples: sec(60, { power: 150 }), steps: [] })).toBeNull()
  })
})

describe('mergeRuns', () => {
  it('joins neighbours at the same share of FTP', () => {
    const rows = [
      { v: 0.5, state: 'done', planned: 60, ridden: 60, target: 100, avgPower: 100, inRange: 1 },
      { v: 0.5, state: 'done', planned: 60, ridden: 60, target: 100, avgPower: 120, inRange: 0 },
      { v: 1, state: 'done', planned: 60, ridden: 60, target: 200, avgPower: 200, inRange: 1 },
    ]
    const m = mergeRuns(rows)
    expect(m).toHaveLength(2)
    expect(m[0]).toMatchObject({ planned: 120, ridden: 120, target: 100, avgPower: 110, inRange: 0.5 })
  })
})
