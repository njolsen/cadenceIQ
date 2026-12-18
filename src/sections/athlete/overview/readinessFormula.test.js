import { describe, it, expect } from 'vitest'
import { formulaRows, FORMULA_RULES, NO_WEARABLE, ESTIMATE_RULE } from './readinessFormula'
import { dayScores, dayOutlook } from './readiness'

const DAY = '2026-12-13'
const free = { wake: '06:00', bed: '22:00', blocks: [] }

describe('formulaRows', () => {
  it('writes out every part with today\'s inputs, score, weight and what it adds', () => {
    const s = dayScores({ ...free, recovery: 61, usual: 65, load: { ctl: 58, atl: 74.2, yesterdayTss: 12 }, outlook: dayOutlook({ day: DAY }) })
    const f = formulaRows(s)
    expect(f.rows.map(r => [r.name, r.inputs, r.score, r.weight, r.points])).toEqual([
      ['Fresh', '12 TSS ÷ CTL 58', 94, '25%', 23.5],
      ['Form', '−28% of fitness, line −30%', 63, '25%', 15.8],
      ['Recovery', '61 vs your usual 65', 71, '30%', 21.3],
      ['Life', 'Nothing booked or reported', 100, '20%', 20],
    ])
    expect(f.rows[0].rule).toBe(FORMULA_RULES.fresh)
    expect(f.total).toBe('Readiness = Fresh 94 × 25% + Form 63 × 25% + Recovery 71 × 30% + Life 100 × 20%')
    expect(f.cap).toBeNull()
  })
  it('says what was left out, how the weights were rescaled, and a cap', () => {
    const f = formulaRows(dayScores({ ...free, stress: 'mild', illness: 'sick' }))
    expect(f.rows[0]).toMatchObject({ inputs: 'Not counted: too few rides yet (fitness under 10)', score: null })
    expect(f.rows[2].inputs).toMatch(/^Not counted: no recovery from your wearable this morning yet/)
    expect(formulaRows(dayScores({ ...free }), { wearable: false }).rows[2].inputs).toBe(NO_WEARABLE)
    expect(f.rows[3].inputs).toBe('Mild stress −20, Feeling sick −100')
    expect(f.total).toMatch(/^Readiness = Life 0 × 100% \(the parts counted, weights rescaled from Fresh 25%, Form 25%, Recovery 30%, Life 20%\)$/)
  })
  it('names a cap', () => {
    expect(formulaRows(dayScores({ ...free, recovery: 95, injury: 'major' })).cap).toBe("Capped at 15: a major injury (can't train)")
    expect(formulaRows(dayScores({ ...free, recovery: 95, illness: 'severe' })).cap).toBe('Capped at 15: very sick')
  })
  it('writes out a recovery worked out by CadenceIQ (CIQ-169)', () => {
    const row = formulaRows(dayScores({ ...free, recovery: 64, recoveryEstimated: true, usual: 60 })).rows[2]
    expect(row.inputs).toBe('64 (worked out by CadenceIQ) vs your usual 60')
    expect(row.rule).toBe(`${FORMULA_RULES.recovery}. ${ESTIMATE_RULE}`)
    expect(ESTIMATE_RULE).toMatch(/HRV 50%, resting heart rate 30%, sleep 20%/)
    expect(formulaRows(dayScores({ ...free, recovery: 64, usual: 60 })).rows[2].rule).toBe(FORMULA_RULES.recovery)
  })
})
