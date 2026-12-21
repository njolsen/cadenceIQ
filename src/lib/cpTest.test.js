import { describe, expect, it } from 'vitest'
import { addEffortSecond, CP, cpLabTest, cpProtocol, cpResult, effortAt, effortResult, warningText } from './cpTest'
import { rideSteps, stepAt } from './ride/ride'
import { cleanResults } from './labTests'

describe('cpProtocol', () => {
  it('lays out warm-up, 3 min, 30 min easy, 12 min, cool-down', () => {
    const p = cpProtocol()
    const steps = rideSteps(p.blocks)
    expect(steps.map(s => s.dur / 60)).toEqual([10, 5, 5, 3, 30, 12, 10])
    expect(p.minutes).toBe(75)
    expect(p.free).toEqual([3, 5])
    expect(steps[p.efforts[0].step].dur).toBe(180)
    expect(steps[p.efforts[1].step].dur).toBe(720)
    // The efforts are hard steps, so the ride view counts down to them.
    expect(steps[3].v).toBeGreaterThanOrEqual(0.88)
    expect(steps[5].v).toBeGreaterThanOrEqual(0.88)
  })

  it('knows which effort is now and next', () => {
    const p = cpProtocol()
    const steps = rideSteps(p.blocks)
    expect(effortAt(p, stepAt(steps, 60))).toMatchObject({ now: null, next: { n: 1 } })
    expect(effortAt(p, stepAt(steps, 20 * 60 + 30))).toMatchObject({ now: { n: 1 }, next: { n: 2 } })
    expect(effortAt(p, stepAt(steps, 40 * 60))).toMatchObject({ now: null, next: { n: 2 } })
    expect(effortAt(p, stepAt(steps, 70 * 60))).toMatchObject({ now: null, next: null })
  })
})

describe('efforts', () => {
  const ride = (step, watts, seconds) => {
    let t = {}
    for (let i = 0; i < seconds; i++) t = addEffortSecond(t, step, watts)
    return t
  }
  it('averages an effort ridden long enough', () => {
    expect(effortResult(ride(3, 400, 180), { step: 3, min: 3 })).toEqual({ watts: 400, seconds: 180 })
    expect(effortResult(ride(3, 400, 170), { step: 3, min: 3 })).toEqual({ watts: 400, seconds: 170 })
    expect(effortResult(ride(3, 400, 100), { step: 3, min: 3 })).toBeNull()
    expect(effortResult({}, { step: 3, min: 3 })).toBeNull()
  })
  it('skips missing readings and counts coasting as 0 W', () => {
    let t = addEffortSecond({}, 3, null)
    t = addEffortSecond(t, 3, 300)
    t = addEffortSecond(t, 3, -5)
    expect(t[3]).toEqual({ sum: 300, n: 2 })
  })
})

describe('cpResult', () => {
  it('fits the 2-parameter model', () => {
    // work: 400 × 180 = 72 kJ, 300 × 720 = 216 kJ → CP = 144 kJ / 540 s = 266.7 W, W′ = 133.3 × 180 = 24 kJ
    expect(cpResult({ watts: 400, seconds: 180 }, { watts: 300, seconds: 720 }))
      .toMatchObject({ cp: 267, wPrimeKj: 24, warning: null })
  })
  it('uses the seconds actually ridden', () => {
    const r = cpResult({ watts: 400, seconds: 170 }, { watts: 300, seconds: 720 })
    expect(r.cp).toBe(Math.round((300 * 720 - 400 * 170) / 550))
  })
  it('refuses efforts in the wrong order or missing', () => {
    expect(cpResult({ watts: 290, seconds: 180 }, { watts: 300, seconds: 720 })).toEqual({ error: 'order' })
    expect(cpResult(null, { watts: 300, seconds: 720 })).toEqual({ error: 'missing' })
  })
  it('warns when W′ is out of the usual range', () => {
    expect(cpResult({ watts: 310, seconds: 180 }, { watts: 300, seconds: 720 }).warning).toBe('low')
    expect(cpResult({ watts: 600, seconds: 180 }, { watts: 300, seconds: 720 }).warning).toBe('high')
    expect(warningText('low')).toMatch(`${CP.W_PRIME_KJ.min} kJ`)
    expect(warningText(null)).toBeNull()
  })
})

describe('cpLabTest', () => {
  it('is a My Lab test from CadenceIQ whose numbers pass the form', () => {
    const t = cpLabTest(cpResult({ watts: 400, seconds: 180 }, { watts: 300, seconds: 720 }), '2026-12-21')
    expect(t).toMatchObject({ kind: 'cp', source: 'cadenceiq', date: '2026-12-21', results: { cpWatts: 267, wPrimeKj: 24, p3Watts: 400, p12Watts: 300 } })
    const { errors } = cleanResults('cp', Object.fromEntries(Object.entries(t.results).map(([k, v]) => [k, String(v)])))
    expect(errors).toEqual({})
  })
})
