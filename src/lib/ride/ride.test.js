import { describe, expect, it } from 'vitest'
import { ergProblemText, ergWatts, averagePower, keepRecent, addSecond, backTo, pedaling, clampBias, clock, combine, countdown, emptyStats, rideLength, rideSteps, rideSummary, rideable, skipTo, stepAt, stepLabel, targetWatts } from './ride'

// 10 min warm-up at 60%, then 2 × (4 min at 105% / 2 min at 50%).
const BLOCKS = [
  { type: 'recovery', durationMin: 10, ftpPct: 60 },
  { type: 'hard_easy', sets: 2, workMin: 4, workFtpPct: 105, restMin: 2, restFtpPct: 50 },
]
const steps = rideSteps(BLOCKS)

describe('rideSteps', () => {
  it('marks the steps of a block ridden by feel (CIQ-202)', () => {
    const feel = rideSteps([{ type: 'warmup', durationMin: 5, ftpPct: 60 }, { type: 'hard_easy', sets: 2, workMin: 4, restMin: 2, feel: true }])
    expect(feel.map(s => Boolean(s.feel))).toEqual([false, true, true, true, true])
    expect(ergWatts(feel, 298, 250, 100, feel.filter(s => s.feel).map(s => s.index))).toBe(150) // no early ERG into a by-feel step
  })
  it('times every step in seconds, back to back', () => {
    expect(steps.map(s => [s.start, s.dur, s.v])).toEqual([[0, 600, 0.6], [600, 240, 1.05], [840, 120, 0.5], [960, 240, 1.05], [1200, 120, 0.5]])
    expect(rideLength(steps)).toBe(1320)
  })
  it('drops steps with no length; no blocks → nothing to ride', () => {
    expect(rideSteps([{ type: 'recovery', durationMin: 0 }])).toEqual([])
    expect(rideable({ blocks: [] })).toBe(false)
    expect(rideable({ blocks: BLOCKS })).toBe(true)
  })
})

describe('stepAt', () => {
  it('finds the step, time into it and left', () => {
    expect(stepAt(steps, 0)).toMatchObject({ step: { index: 0 }, into: 0, left: 600, done: false })
    expect(stepAt(steps, 650)).toMatchObject({ step: { index: 1 }, next: { index: 2 }, into: 50, left: 190 })
    expect(stepAt(steps, 1319)).toMatchObject({ step: { index: 4 }, next: null, left: 1 })
  })
  it('is done at the end', () => {
    expect(stepAt(steps, 1320)).toMatchObject({ done: true, step: { index: 4 } })
    expect(stepAt([], 5).done).toBe(true)
  })
})

describe('targets', () => {
  it('watts from FTP and intensity; none without FTP', () => {
    expect(targetWatts(steps[1], 250)).toBe(263)
    expect(targetWatts(steps[1], 250, 95)).toBe(249)
    expect(targetWatts(steps[1], null)).toBeNull()
    expect(stepLabel(steps[1], 250)).toBe('Z4 · 105% FTP · 263 W')
    expect(stepLabel(steps[1], null)).toBe('Z4 · 105% FTP')
  })
  it('keeps intensity between 50 and 150%', () => {
    expect(clampBias(40)).toBe(50)
    expect(clampBias(160)).toBe(150)
  })
})

describe('moving around', () => {
  it('skip goes to the next step; back to this one, or the one before near its start', () => {
    expect(skipTo(steps, 100)).toBe(600)
    expect(skipTo(steps, 1320)).toBe(1320)
    expect(backTo(steps, 700)).toBe(600)
    expect(backTo(steps, 602)).toBe(0)
    expect(backTo(steps, 2)).toBe(0)
  })
  it('counts down the last 5 seconds before a hard step only', () => {
    expect(countdown(steps, 594)).toBeNull()
    expect(countdown(steps, 595)).toBe(5)
    expect(countdown(steps, 599)).toBe(1)
    expect(countdown(steps, 835)).toBeNull() // hard → easy
    expect(countdown(steps, 955)).toBe(5)
  })
})

describe('pedaling', () => {
  it('runs on power above 0, else cadence, else can\'t tell', () => {
    expect(pedaling({ power: 180, cadence: 0 })).toBe(true)
    expect(pedaling({ power: 0, cadence: 90 })).toBe(false)
    expect(pedaling({ cadence: 85 })).toBe(true)
    expect(pedaling({ cadence: 0 })).toBe(false)
    expect(pedaling({ hr: 120 })).toBe(true)
    expect(pedaling()).toBe(true)
  })
})

describe('numbers', () => {
  it('clock', () => {
    expect(clock(0)).toBe('0:00')
    expect(clock(65)).toBe('1:05')
    expect(clock(3723)).toBe('1:02:03')
  })
  it('averages skip missing heart rate and cadence but count zero watts', () => {
    let s = emptyStats()
    s = addSecond(s, { power: 200, hr: 120, cadence: 90 })
    s = addSecond(s, { power: 0, cadence: 0 })
    s = addSecond(s, {})
    const sum = rideSummary(s, 250)
    expect(sum).toMatchObject({ seconds: 3, avgPower: 100, maxPower: 200, avgHr: 120, avgCadence: 90 })
  })
  it('scores the ride with lib/tss.js: an hour at FTP is 100', () => {
    let s = emptyStats()
    for (let i = 0; i < 3600; i++) s = addSecond(s, { power: 250 })
    expect(rideSummary(s, 250)).toMatchObject({ np: 250, tss: 100, tssEstimated: false })
  })
  it('without power or FTP the TSS is an estimate', () => {
    let s = emptyStats()
    for (let i = 0; i < 3600; i++) s = addSecond(s, { hr: 130 })
    expect(rideSummary(s, 250)).toMatchObject({ avgPower: null, tssEstimated: true })
  })
  it('combine: a power meter over the trainer, the strap for heart rate', () => {
    expect(combine({ trainer: { power: 150, cadence: 88, speedKmh: 30 }, power: { power: 160 }, hr: { hr: 130 } }))
      .toEqual({ power: 160, power3s: 160, cadence: 88, hr: 130, speedKmh: 30 })
    expect(combine({ trainer: { power: 150, power3s: 162 } }).power3s).toBe(162)
    expect(combine({ cadence: { cadence: 85 } })).toEqual({ power: undefined, cadence: 85, hr: undefined, speedKmh: undefined })
  })
})

describe('averagePower', () => {
  it('averages the last 3 seconds of readings', () => {
    let pts = []
    for (const [at, power] of [[0, 300], [1000, 180], [2000, 220], [3000, 200]]) pts = keepRecent(pts, { at, power })
    expect(pts.map(p => p.at)).toEqual([1000, 2000, 3000])
    expect(averagePower(pts, 3000)).toBe(200)
    expect(averagePower(pts, 4500)).toBe(210) // the 1000 one is older than 3 s
    expect(averagePower(pts, 9000)).toBeNull()
    expect(averagePower([], 0)).toBeNull()
  })
})

describe('ergProblemText', () => {
  it('says what to do for each answer', () => {
    expect(ergProblemText('not permitted')).toMatch(/Close other apps/)
    expect(ergProblemText('control lost')).toMatch(/Close other apps/)
    expect(ergProblemText('not supported')).toMatch(/by feel/)
    expect(ergProblemText('failed')).toMatch(/Trying again/)
  })
})
