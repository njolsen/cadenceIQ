import { describe, expect, it } from 'vitest'
import { cleanMmol, cubicAt, fitCubic, LACTATE, labTestFrom, lactateProtocol, lactateResult, modifiedDmax, protocolText, testStep, wattsAtLactate } from './lactateTest'

const W = [125, 145, 165, 185, 205, 225, 245, 265]
const L = [1.0, 1.0, 1.1, 1.3, 1.8, 2.6, 3.9, 6.0]
const H = [118, 124, 131, 139, 147, 156, 166, 176]
const POINTS = W.map((watts, i) => ({ watts, lactate: L[i], hr: H[i] }))

describe('the protocol', () => {
  it('builds steps from FTP', () => {
    const p = lactateProtocol(250)
    expect(p.start).toBe(125)
    expect(p.step).toBe(20)
    expect(p.steps.map(s => s.watts)).toEqual([125, 145, 165, 185, 205, 225, 245, 265, 285])
    expect(p.steps.every(s => s.min === LACTATE.STEP_MIN)).toBe(true)
    expect(p.blocks).toHaveLength(p.steps.length + 2)
    expect(p.blocks[1].ftpPct / 100 * 250).toBeCloseTo(125)
    expect(lactateProtocol(null)).toBeNull()
    expect(protocolText(p)[1]).toContain('from 125 W, 20 W harder each time, up to 285 W')
  })
  it('knows which ride step is which test step', () => {
    const p = lactateProtocol(250)
    expect(testStep(p, 0)).toBeNull()
    expect(testStep(p, 1).watts).toBe(125)
    expect(testStep(p, p.steps.length + 1)).toBeNull()
  })
  it('cleans a typed reading', () => {
    expect(cleanMmol('2,34')).toBe(2.3)
    expect(cleanMmol('0.1')).toBeNull()
    expect(cleanMmol('abc')).toBeNull()
    expect(cleanMmol('')).toBeNull()
  })
})

describe('the thresholds', () => {
  it('finds the watts at a lactate by a straight line', () => {
    expect(wattsAtLactate(POINTS, 1.5)).toBeCloseTo(193)
    expect(wattsAtLactate(POINTS, 4)).toBeCloseTo(245.95, 1)
    expect(wattsAtLactate(POINTS, 9)).toBeNull()
  })
  it('fits a cubic exactly to cubic points', () => {
    const f = w => 0.5 + 0.2 * (w / 100) - 0.3 * (w / 100) ** 2 + 0.25 * (w / 100) ** 3
    const coef = fitCubic(W.map(watts => ({ watts, lactate: f(watts) })))
    expect(coef[0]).toBeCloseTo(0.5, 6)
    expect(coef[3]).toBeCloseTo(0.25, 6)
    expect(cubicAt(coef, 200)).toBeCloseTo(f(200), 6)
    expect(fitCubic(POINTS.slice(0, 3))).toBeNull()
  })
  it('puts the modified Dmax between LT1 and 4 mmol/L', () => {
    const d = modifiedDmax(POINTS)
    expect(d).toBeGreaterThan(205)
    expect(d).toBeLessThan(250)
  })
  it('works out LT1 and LT2 with heart rate', () => {
    const r = lactateResult(POINTS)
    expect(r.baseline).toBe(1)
    expect(r.lt1).toEqual({ watts: 193, hr: 142, lactate: 1.5 })
    expect(r.obla.watts).toBe(246)
    expect(r.method).toBe('dmax')
    expect(r.lt2).toBe(r.dmax)
    expect(r.lt2.watts).toBeGreaterThan(r.lt1.watts)
    expect(r.lt2.hr).toBeGreaterThan(r.lt1.hr)
    expect(r.peak).toBe(6)
  })
  it('uses a lower resting reading as the baseline', () => {
    expect(lactateResult(POINTS, 0.8).baseline).toBe(0.8)
    expect(lactateResult(POINTS, 0.8).lt1.watts).toBe(185)
  })
  it('falls back to 4 mmol/L, or none, with few readings', () => {
    const few = [{ watts: 150, lactate: 1.2 }, { watts: 200, lactate: 2.5 }, { watts: 250, lactate: 4.6 }]
    const r = lactateResult(few)
    expect(r.method).toBe('obla')
    expect(r.lt2.watts).toBe(236)
    expect(r.lt2.hr).toBeNull()
    expect(lactateResult(few.slice(0, 2)).lt2).toBeNull()
    expect(lactateResult([{ watts: 150, lactate: 1 }])).toBeNull()
  })
  it('becomes a My Lab test', () => {
    const t = labTestFrom(lactateResult(POINTS), '2026-12-21')
    expect(t).toMatchObject({ kind: 'lactate', source: 'cadenceiq', date: '2026-12-21' })
    expect(t.results.lt1Watts).toBe(193)
    expect(t.results.steps).toHaveLength(8)
    expect(t.notes).toContain('modified Dmax')
    expect(t.notes).toContain('125 W 1 (118 bpm)')
  })
})
