import { describe, it, expect } from 'vitest'
import {
  cleanResults, resultsToForm, resultRows, rideThresholds, canUseInRides, rideUseHint, sortTests,
  labReportError, reportExt, labReportName, testTitle,
} from './labTests'

describe('cleanResults', () => {
  it('keeps the numbers given, rounded, and skips empty fields', () => {
    const { results, errors } = cleanResults('lactate', { lt1Watts: '201.4', lt1Hr: '', lt2Watts: '275', lt2Hr: '168', baseline: '1,1' })
    expect(results).toEqual({ lt1Watts: 201, lt2Watts: 275, lt2Hr: 168, baseline: 1.1 })
    expect(errors).toEqual({})
  })

  it('says which number is out of range or not a number', () => {
    const { results, errors } = cleanResults('vo2max', { vo2max: '120', maxHr: 'abc', lt1Watts: '180' })
    expect(results).toEqual({ lt1Watts: 180 })
    expect(errors.vo2max).toBe('VO2max must be 20–95 ml/kg/min')
    expect(errors.maxHr).toMatch(/Max heart rate must be/)
  })

  it('wants the second threshold above the first', () => {
    expect(cleanResults('lactate', { lt1Watts: '280', lt2Watts: '260' }).errors.lt2Watts).toMatch(/above the first/)
    expect(cleanResults('lactate', { lt1Hr: '170', lt2Hr: '150' }).errors.lt2Hr).toMatch(/above the first/)
  })

  it('takes weights in the profile units and stores kg', () => {
    expect(cleanResults('dexa', { leanMassKg: '132.3' }, 'imperial').results.leanMassKg).toBe(60)
    expect(cleanResults('dexa', { leanMassKg: '60' }, 'metric').results.leanMassKg).toBe(60)
    expect(cleanResults('dexa', { leanMassKg: '20' }, 'imperial').errors.leanMassKg).toBe('Lean mass must be 44.1–287 lb')
  })

  it('has no fields for other tests', () => {
    expect(cleanResults('other', { anything: '5' })).toEqual({ results: {}, errors: {} })
  })
})

describe('showing results', () => {
  const dexa = { kind: 'dexa', results: { bodyFatPct: 12.4, leanMassKg: 60 } }
  it('lists the saved numbers in field order, weights in the profile units', () => {
    expect(resultRows(dexa, 'imperial')).toEqual([
      { key: 'bodyFatPct', label: 'Body fat', value: 12.4, unit: '%' },
      { key: 'leanMassKg', label: 'Lean mass', value: 132.3, unit: 'lb' },
    ])
    expect(resultsToForm('dexa', dexa.results, 'metric')).toEqual({ bodyFatPct: '12.4', leanMassKg: '60' })
  })

  it('titles a test by its name, else its kind', () => {
    expect(testTitle({ kind: 'rmr' })).toBe('RMR test')
    expect(testTitle({ kind: 'other', name: ' Sweat test ' })).toBe('Sweat test')
  })
})

describe('using a test in rides', () => {
  it('gives LT1 / LT2 from a lactate or VO2max test with a threshold power', () => {
    const t = { kind: 'lactate', date: '2026-12-01', results: { lt1Watts: 200, lt1Hr: 140, lt2Watts: 270 } }
    expect(rideThresholds(t)).toEqual({ lt1: { watts: 200, hr: 140 }, lt2: { watts: 270, hr: null }, date: '2026-12-01' })
    expect(canUseInRides({ kind: 'vo2max', results: { lt2Watts: 280 } })).toBe(true)
  })

  it('needs a threshold power, and only lactate and VO2max tests count', () => {
    expect(canUseInRides({ kind: 'lactate', results: { lt1Hr: 140 } })).toBe(false)
    expect(rideUseHint({ kind: 'lactate', results: {} })).toMatch(/LT1 or LT2 power/)
    expect(canUseInRides({ kind: 'dexa', results: { lt1Watts: 200 } })).toBe(false)
    expect(rideUseHint({ kind: 'dexa', results: {} })).toBeNull()
  })
})

it('sorts tests newest first', () => {
  const tests = [{ id: 'a', date: '2026-01-01' }, { id: 'b', date: '2026-06-01' }, { id: 'c', date: '2026-06-01', createdAt: '2026-06-02' }]
  expect(sortTests(tests).map(t => t.id)).toEqual(['c', 'b', 'a'])
})

describe('report files', () => {
  it('takes PDF and Word files up to 10 MB', () => {
    expect(labReportError({ name: 'lactate.pdf', size: 1000 })).toBeNull()
    expect(labReportError({ name: 'DEXA.DOCX', size: 1000 })).toBeNull()
    expect(reportExt({ name: 'report', type: 'application/msword' })).toBe('doc')
    expect(labReportError({ name: 'scan.jpg', size: 1000 })).toMatch(/PDF or Word/)
    expect(labReportError({ name: 'big.pdf', size: 11 * 1024 * 1024 })).toMatch(/over 10 MB/)
    expect(labReportError({ name: 'empty.pdf', size: 0 })).toMatch(/empty/)
    expect(labReportError(null)).toMatch(/Choose/)
  })

  it('keeps the file name short and without folders', () => {
    expect(labReportName('C:\\scans\\lactate.pdf')).toBe('lactate.pdf')
    const long = labReportName('x'.repeat(300) + '.docx')
    expect(long.length).toBeLessThanOrEqual(200)
    expect(long.endsWith('.docx')).toBe(true)
  })
})
