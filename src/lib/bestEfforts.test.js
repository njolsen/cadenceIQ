import { describe, it, expect } from 'vitest'
import { perSecond, bestEfforts, cleanEfforts } from './bestEfforts'

const flat = (secs, w) => Array(secs).fill(w)

describe('perSecond', () => {
  it('holds a reading until the next one, for up to 10 s', () => {
    expect(perSecond([{ t: 0, w: 100 }, { t: 3, w: 200 }, { t: 4, w: 300 }])).toEqual([100, 100, 100, 200, 300])
  })
  it('counts a stop as zero watts, so efforts never join across it', () => {
    const out = perSecond([{ t: 0, w: 300 }, { t: 15, w: 300 }])
    expect(out.slice(0, 10)).toEqual(flat(10, 300))
    expect(out.slice(10, 15)).toEqual(flat(5, 0))
    expect(out).toHaveLength(16)
  })
  it('sorts, drops readings without power, and lets a repeated second keep the later reading', () => {
    expect(perSecond([{ t: 2, w: 50 }, { t: 0, w: 10 }, { t: 1, w: null }, { t: 2, w: 60 }, { t: 1, w: 20 }])).toEqual([10, 20, 60])
  })
})

describe('bestEfforts', () => {
  it('the best 1, 5, 8 and 20 minutes of a ride', () => {
    // 10 min at 150 W, 1 min at 400 W, 20 min at 250 W, 5 min easy.
    const w = [...flat(600, 150), ...flat(60, 400), ...flat(1200, 250), ...flat(300, 100)]
    const e = bestEfforts(w)
    expect(e[60]).toBe(400)
    expect(e[300]).toBe(Math.round((60 * 400 + 240 * 250) / 300)) // the minute at 400 + 4 min at 250
    expect(e[1200]).toBe(Math.round((60 * 400 + 1140 * 250) / 1200))
    expect(e[480]).toBe(Math.round((60 * 400 + 420 * 250) / 480))
  })
  it('the two best 8-minute efforts that do not overlap (a 2 × 8 test)', () => {
    const w = [...flat(600, 120), ...flat(480, 320), ...flat(600, 120), ...flat(480, 300), ...flat(300, 100)]
    expect(bestEfforts(w)['480x2']).toEqual([320, 300])
  })
  it('leaves out durations longer than the ride', () => {
    const e = bestEfforts(flat(400, 200))
    expect(e).toEqual({ 5: 200, 60: 200, 300: 200 })
  })
  it('keeps the best 5 seconds and the best hour (CIQ-201)', () => {
    const e = bestEfforts([...flat(10, 900), ...flat(3600, 200)])
    expect(e[5]).toBe(900)
    expect(e[3600]).toBe(Math.round((10 * 900 + 3590 * 200) / 3600))
  })
  it('null without power', () => {
    expect(bestEfforts(flat(2000, 0))).toBeNull()
    expect(bestEfforts([])).toBeNull()
    expect(bestEfforts(flat(30, 300))).toBeNull()
  })
})

describe('cleanEfforts', () => {
  it('keeps whole watts in range and drops anything else', () => {
    expect(cleanEfforts({ 60: 401.4, 300: 0, 480: 'x', 1200: 9000, '480x2': [300, 290.6], junk: 1 })).toEqual({ 60: 401, '480x2': [300, 291] })
    expect(cleanEfforts({ '480x2': [300] })).toBeNull()
    expect(cleanEfforts([1, 2])).toBeNull()
    expect(cleanEfforts(null)).toBeNull()
  })
})
