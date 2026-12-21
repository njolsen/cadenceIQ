import { describe, expect, it } from 'vitest'
import { findDate, guessKind, readLabReport } from './labReport'

const LACTATE = `Endurance Performance Lab
Laboratory: Peak Sports Science, Boulder
Athlete: Sam Rider    Date of birth: 04/12/1988
Test date: November 12, 2026
Protocol: 25 W steps every 4 minutes, starting at 100 W

Stage   Power (W)   Heart rate (bpm)   Lactate (mmol/L)
1       100         112                1.1
2       125         121                1.2

Resting lactate: 0.9 mmol/L
Results
LT1 (aerobic threshold): 190 W at 138 bpm, 1.8 mmol/L
LT2 (anaerobic threshold, 4 mmol): 272 W, 168 bpm
Peak lactate 11.4 mmol/L`

const TABLE = `LACTATE THRESHOLD REPORT
Tested at: City Physio Clinic
12.11.2026
Threshold    Heart rate    Power    Lactate
LT1          138           190      1.8
LT2          168           272      4.0`

const VO2 = `Cardiopulmonary exercise test (VO2max)
Date: 3/9/2026
VO2max: 62.3 ml/kg/min (4.85 L/min)
Peak power: 410 W
Max heart rate: 189 bpm
VT1  205 W  141 bpm
VT2 (RCP) 300 W 171 bpm`

const RMR = `Resting Metabolic Rate test
Report date 2026-10-02
Measured RMR: 1,850 kcal/day
RQ 0.82`

const DEXA = `DXA Body Composition Results
Scan Date: 14 Oct 2026
Region   Fat (g)   Lean (g)   % Fat
Arms     2,100     7,800      20.1
Android  900       3,100      22.0
Total body fat: 14.2 %
Total lean mass: 58,234 g
Total fat mass: 10,890 g
Total BMD 1.245 g/cm2
T-score 1.3`

describe('reading a lab report', () => {
  it('reads a lactate report written out in sentences', () => {
    const r = readLabReport(LACTATE, { today: '2026-12-21' })
    expect(r.kind).toBe('lactate')
    expect(r.date).toBe('2026-11-12')
    expect(r.lab).toBe('Peak Sports Science, Boulder')
    expect(r.results).toEqual({ lt1Watts: 190, lt1Hr: 138, lt2Watts: 272, lt2Hr: 168, baseline: 0.9, peakLactate: 11.4 })
  })

  it('reads a threshold table by its header, heart rate before power', () => {
    const r = readLabReport(TABLE, { today: '2026-12-21' })
    expect(r.kind).toBe('lactate')
    expect(r.date).toBe('2026-11-12')
    expect(r.lab).toBe('City Physio Clinic')
    expect(r.results).toMatchObject({ lt1Watts: 190, lt1Hr: 138, lt2Watts: 272, lt2Hr: 168 })
  })

  it('reads a VO2max test with its ventilatory thresholds', () => {
    const r = readLabReport(VO2, { today: '2026-12-21' })
    expect(r.kind).toBe('vo2max')
    expect(r.date).toBe('2026-03-09')
    expect(r.results).toEqual({ vo2max: 62.3, vo2Watts: 410, maxHr: 189, lt1Watts: 205, lt1Hr: 141, lt2Watts: 300, lt2Hr: 171 })
  })

  it('reads an RMR test', () => {
    const r = readLabReport(RMR)
    expect(r.kind).toBe('rmr')
    expect(r.date).toBe('2026-10-02')
    expect(r.results).toEqual({ rmrKcal: 1850, rer: 0.82 })
  })

  it('reads a DEXA summary, in kg, leaving regions out', () => {
    const r = readLabReport(DEXA)
    expect(r.kind).toBe('dexa')
    expect(r.date).toBe('2026-10-14')
    expect(r.results).toEqual({ bodyFatPct: 14.2, leanMassKg: 58.2, fatMassKg: 10.9, boneDensity: 1.245, tScore: 1.3 })
  })

  it('reads the kind asked for and drops numbers out of range', () => {
    expect(readLabReport('LT1 190 W 138 bpm', { kind: 'vo2max' }).results).toEqual({})
    expect(readLabReport('LT2: 4000 W').results).toEqual({})
    expect(readLabReport('Thanks for visiting').kind).toBe(null)
  })

  it('finds dates in the usual ways and not after today', () => {
    expect(findDate('on 2026-11-12')).toBe('2026-11-12')
    expect(findDate('13/4/2026')).toBe('2026-04-13')
    expect(findDate('Nov 3rd, 2026')).toBe('2026-11-03')
    expect(readLabReport('Test date: 1/5/2027\nlactate', { today: '2026-12-21' }).date).toBe(null)
    expect(guessKind('DEXA scan, BMD')).toBe('dexa')
  })
})
