import { describe, expect, it } from 'vitest'
import { CTL_PATH, cleanPath, ctlPath, pathGap, pathOn, pathPoints, rampCheck, suggestTarget, taperDays } from './ctlPath.js'

const TODAY = '2027-01-04' // a Monday
const RACE = '2027-03-28'  // 83 days later

describe('taperDays', () => {
  it('reads the taper from the plan\'s phases, else the default', () => {
    const phases = [{ name: 'Build', startWeek: 1 }, { name: 'Taper', startWeek: 11 }, { name: 'Race week', startWeek: 12 }]
    expect(taperDays({ phases, planStart: TODAY, raceDate: RACE })).toBe(13) // Mar 15 → Mar 28
    expect(taperDays({ phases: [{ name: 'Race week', startWeek: 12 }], planStart: TODAY, raceDate: RACE })).toBe(6)
    expect(taperDays({ phases: [{ name: 'Base', startWeek: 1 }], planStart: TODAY, raceDate: RACE })).toBe(CTL_PATH.TAPER_DAYS)
    expect(taperDays({ phases, planStart: '2026-06-01', raceDate: RACE })).toBe(CTL_PATH.TAPER_MAX)
  })
})

describe('suggestTarget', () => {
  it('adds a safe ramp a week of building to today\'s CTL', () => {
    // 83 days − 10 taper = 73 days ≈ 10.4 weeks × 4 = 41.7 → 50 + 42
    expect(suggestTarget({ ctl: 50, today: TODAY, raceDate: RACE })).toBe(92)
    expect(suggestTarget({ ctl: 50, today: TODAY, raceDate: RACE, taper: 20 })).toBe(86)
  })
  it('stays in range, and needs a CTL and a race ahead', () => {
    expect(suggestTarget({ ctl: 170, today: TODAY, raceDate: RACE })).toBe(CTL_PATH.MAX)
    expect(suggestTarget({ ctl: null, today: TODAY, raceDate: RACE })).toBeNull()
    expect(suggestTarget({ ctl: 50, today: TODAY, raceDate: TODAY })).toBeNull()
    expect(suggestTarget({ ctl: 50, today: TODAY, raceDate: null })).toBeNull()
  })
})

describe('ctlPath and pathOn', () => {
  const path = ctlPath({ ctl: 50.04, today: TODAY, target: 80, raceDate: RACE })

  it('builds to the target at the taper, then dips to race day', () => {
    expect(path).toEqual({ startDate: TODAY, startCtl: 50, target: 80, peakDate: '2027-03-18', raceDate: RACE, raceCtl: 73.6 })
    expect(pathOn(path, TODAY)).toBe(50)
    expect(pathOn(path, '2027-03-18')).toBe(80)
    expect(pathOn(path, RACE)).toBe(73.6)
    expect(pathOn(path, '2027-02-10')).toBeCloseTo(50 + 30 * (37 / 73), 1) // halfway-ish along the build
    expect(pathOn(path, '2027-03-23')).toBeCloseTo(80 - 6.4 / 2, 1)          // halfway through the taper
  })

  it('is nothing outside its dates', () => {
    expect(pathOn(path, '2027-01-03')).toBeNull()
    expect(pathOn(path, '2027-03-29')).toBeNull()
    expect(pathOn(null, TODAY)).toBeNull()
  })

  it('refuses what it can\'t draw, and keeps a week of building on a short run-in', () => {
    expect(ctlPath({ ctl: null, today: TODAY, target: 80, raceDate: RACE })).toBeNull()
    expect(ctlPath({ ctl: 50, today: TODAY, target: 'x', raceDate: RACE })).toBeNull()
    expect(ctlPath({ ctl: 50, today: TODAY, target: 500, raceDate: RACE })).toBeNull()
    expect(ctlPath({ ctl: 50, today: RACE, target: 80, raceDate: RACE })).toBeNull()
    const short = ctlPath({ ctl: 50, today: TODAY, target: 55, raceDate: '2027-01-14' })
    expect(short.peakDate).toBe('2027-01-11') // 10 days: 7 of building, a 3-day taper
  })
})

describe('cleanPath', () => {
  it('keeps a good saved path and drops anything else', () => {
    const path = ctlPath({ ctl: 50, today: TODAY, target: 80, raceDate: RACE })
    expect(cleanPath({ ...path, extra: 1 })).toEqual(path)
    expect(cleanPath(null)).toBeNull()
    expect(cleanPath({ ...path, target: '80' })).toBeNull()
    expect(cleanPath({ ...path, peakDate: '2027-04-01' })).toBeNull()
  })
})

describe('rampCheck', () => {
  const at = target => rampCheck(ctlPath({ ctl: 50, today: TODAY, target, raceDate: RACE }))
  it('says how steep the build is', () => {
    expect(at(80)).toMatchObject({ ramp: 2.9, level: 'ok' })
    expect(at(95).level).toBe('ambitious')
    expect(at(130).level).toBe('steep')
    expect(at(130).text).toMatch(/too steep/)
    expect(at(45).level).toBe('down')
    expect(rampCheck(null)).toBeNull()
  })
})

describe('pathGap', () => {
  const path = ctlPath({ ctl: 50, today: TODAY, target: 80, raceDate: RACE })
  it('says how far above or below the path today is', () => {
    expect(pathGap(path, TODAY, 54.2)).toEqual({ path: 50, ctl: 54, gap: 4, text: '4 above path' })
    expect(pathGap(path, TODAY, 46.6)).toEqual({ path: 50, ctl: 47, gap: -3, text: '3 below path' })
    expect(pathGap(path, TODAY, 50.4).text).toBe('on path')
    expect(pathGap(path, '2026-12-01', 50)).toBeNull()
    expect(pathGap(path, TODAY, null)).toBeNull()
    expect(pathGap(null, TODAY, 50)).toBeNull()
  })
})

describe('pathPoints', () => {
  it('gives one point a day inside the path', () => {
    const path = ctlPath({ ctl: 50, today: TODAY, target: 80, raceDate: RACE })
    const pts = pathPoints(path, '2027-01-01', '2027-01-06')
    expect(pts.map(p => p.date)).toEqual(['2027-01-04', '2027-01-05', '2027-01-06'])
    expect(pathPoints(path, '2027-03-27', '2027-04-30')).toHaveLength(2)
    expect(pathPoints(null, TODAY, RACE)).toEqual([])
  })
})
