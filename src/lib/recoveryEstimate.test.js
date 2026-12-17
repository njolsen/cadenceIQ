import { describe, it, expect } from 'vitest'
import { estimateRecovery, withEstimates, USUAL_SCORE, MIN_DAYS } from './recoveryEstimate'

const date = n => `2026-11-${String(n).padStart(2, '0')}`
// 14 ordinary Apple days: HRV 45–55, RHR 50–54, sleep 7–8 h.
const history = Array.from({ length: 14 }, (_, i) => ({
  date: date(i + 1), source: 'apple', recovery: null,
  hrv: 45 + (i % 3) * 5, rhr: 50 + (i % 3) * 2, sleep: 7 + (i % 3) * 0.5,
}))
const today = v => ({ date: '2026-11-15', source: 'apple', recovery: null, ...v })

describe('estimateRecovery', () => {
  it('an ordinary morning scores about the usual', () => {
    const est = estimateRecovery(today({ hrv: 50, rhr: 52, sleep: 7.5 }), history)
    expect(Math.abs(est.score - USUAL_SCORE)).toBeLessThanOrEqual(2)
    expect(est.parts.map(p => p.key)).toEqual(['hrv', 'rhr', 'sleep'])
  })
  it('higher HRV, lower resting HR and more sleep score higher; the reverse lower', () => {
    const good = estimateRecovery(today({ hrv: 65, rhr: 47, sleep: 8.5 }), history).score
    const bad = estimateRecovery(today({ hrv: 35, rhr: 60, sleep: 5 }), history).score
    expect(good).toBeGreaterThan(80)
    expect(bad).toBeLessThan(33)
  })
  it('stays within 1–99 however far off a reading is', () => {
    expect(estimateRecovery(today({ hrv: 500, rhr: 20, sleep: 15 }), history).score).toBeLessThanOrEqual(99)
    expect(estimateRecovery(today({ hrv: 5, rhr: 120, sleep: 0.5 }), history).score).toBeGreaterThanOrEqual(1)
  })
  it(`needs ${MIN_DAYS} days of the same wearable before`, () => {
    expect(estimateRecovery(today({ hrv: 50 }), history.slice(0, MIN_DAYS - 1))).toBeNull()
    expect(estimateRecovery(today({ hrv: 50 }), history.slice(0, MIN_DAYS))).not.toBeNull()
    expect(estimateRecovery(today({ hrv: 50 }), history.map(d => ({ ...d, source: 'whoop' })))).toBeNull()
  })
  it('counts only what today has, with the weights shared out', () => {
    const est = estimateRecovery(today({ hrv: 60 }), history)
    expect(est.parts).toEqual([expect.objectContaining({ key: 'hrv', weight: 1 })])
    expect(est.score).toBeGreaterThan(USUAL_SCORE)
  })
  it('leaves out days after today and older than 30 days', () => {
    const later = history.map(d => ({ ...d, date: d.date.replace('2026-11', '2026-12') }))
    expect(estimateRecovery(today({ hrv: 50 }), later)).toBeNull()
    const old = history.map(d => ({ ...d, date: d.date.replace('2026-11', '2026-09') }))
    expect(estimateRecovery(today({ hrv: 50 }), old)).toBeNull()
  })
})

describe('withEstimates', () => {
  it('fills days without a score and keeps a wearable\'s own score', () => {
    const days = [...history, today({ hrv: 60, rhr: 50, sleep: 8 }), { date: '2026-11-15', source: 'whoop', recovery: 40, hrv: 30 }]
    const out = withEstimates(days)
    const apple = out.find(d => d.date === '2026-11-15' && d.source === 'apple')
    expect(apple.recoveryEstimated).toBe(true)
    expect(apple.recovery).toBeGreaterThan(USUAL_SCORE)
    expect(out.find(d => d.source === 'whoop')).toEqual(days.at(-1))
    expect(out[0].recovery).toBeNull()   // the first day has nothing before it
  })
})
