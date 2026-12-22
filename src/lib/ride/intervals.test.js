import { describe, expect, it } from 'vitest'
import { CAR, carShout, intervalSet, isEffort, SHOUTS } from './intervals'
import { ergWatts, rideSteps } from './ride'

const flat = list => list.map(([dur, v], index) => ({ index, dur, v }))
const work = [240, 1.05], easy = [120, 0.55]

describe('interval sets', () => {
  it('counts a block of repeats, and its rests', () => {
    const steps = rideSteps([
      { type: 'warmup', durationMin: 10, ftpPct: 60 },
      { type: 'hard_easy', sets: 3, workMin: 4, workFtpPct: 105, restMin: 2, restFtpPct: 55 },
      { type: 'recovery', durationMin: 5, ftpPct: 50 },
      { type: 'hard_easy', sets: 2, workMin: 4, workFtpPct: 105, restMin: 2, restFtpPct: 55 },
    ])
    expect(intervalSet(steps, 3)).toEqual({ n: 2, of: 3, rest: false })
    expect(intervalSet(steps, 4)).toEqual({ n: 2, of: 3, rest: true })
    expect(intervalSet(steps, 8)).toEqual({ n: 1, of: 2, rest: false }) // the next block starts again
    expect(intervalSet(steps, 0)).toBeNull()
  })
  it('finds sets written out step by step, split by a longer break', () => {
    const steps = flat([work, easy, work, easy, [300, 0.5], work, easy, work])
    expect(intervalSet(steps, 2)).toEqual({ n: 2, of: 2, rest: false })
    expect(intervalSet(steps, 5)).toEqual({ n: 1, of: 2, rest: false })
  })
  it('knows an effort', () => {
    const steps = flat([[1800, 0.8], [1200, 0.95], work, easy])
    expect(isEffort(steps, 0)).toBe(false) // one steady tempo step
    expect(isEffort(steps, 1)).toBe(true)
    expect(isEffort(steps, 3)).toBe(false)
  })
})

describe('the team car', () => {
  it('passes at the start, halfway and near the end of a long interval', () => {
    const at = into => carShout({ dur: 240, into })?.key ?? null
    expect([at(0), at(CAR.START_AT), at(120), at(220), at(60)]).toEqual([null, 'start', 'half', 'end', null])
  })
  it('passes less on short ones, and says when it is the last', () => {
    expect(carShout({ dur: 15, into: CAR.START_AT })).toBeNull()
    expect(carShout({ dur: 30, into: CAR.START_AT + CAR.DRIVE_S })).toBeNull()
    expect(SHOUTS.last).toContain(carShout({ dur: 240, into: 5, last: true }).text)
  })
})

describe('ERG ahead of the step', () => {
  const steps = flat([[60, 0.5], [60, 1], [60, 0.6]]).map((s, i) => ({ ...s, start: i * 60, end: (i + 1) * 60 }))
  it('sends the next watts just before the change', () => {
    expect(ergWatts(steps, 57, 200)).toBe(100)
    expect(ergWatts(steps, 58, 200)).toBe(200)
    expect(ergWatts(steps, 179, 200)).toBe(120)
  })
  it('waits when the next step is ridden free', () => {
    expect(ergWatts(steps, 59, 200, 100, [1])).toBe(100)
  })
})
