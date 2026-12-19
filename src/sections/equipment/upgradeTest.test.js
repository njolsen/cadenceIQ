import { describe, it, expect } from 'vitest'
import { cleanCourse, cleanRuns, matchesCourse, protocolSteps, runCandidates, sideOf, testResult, verdictText, TEST } from './upgradeTest'

// A ride as assignRides() gives it: km and minutes, on a bike.
let n = 0
const ride = (date, { km = 20, min = 40, climb = 150, power = 220, hr = 150, bikeId = 'b1', indoor = false } = {}) => ({
  id: `upload_${++n}`, date, distance_m: km * 1000, moving_time_s: min * 60, elevation_gain_m: climb,
  avg_power: power, avg_hr: hr, bikeId, indoor,
})
const change = { id: 'part:c1', kind: 'part', bikeId: 'b1', date: '2026-11-01' }

describe('course and runs', () => {
  it('keeps only known kinds, pacing and sensible targets', () => {
    expect(cleanCourse({ name: ' Hill ', kind: 'climb', pacing: 'hr', target: '152.4' })).toEqual({ name: 'Hill', kind: 'climb', pacing: 'hr', target: 152 })
    expect(cleanCourse({ kind: 'track', pacing: 'x', target: -5 })).toEqual({ name: '', kind: 'loop', pacing: 'power', target: null })
  })
  it('drops duplicate rides, unknown sides and odd temperatures', () => {
    const runs = cleanRuns([
      { ride: 'a', side: 'before', wind: 'calm', tempC: '12.6' },
      { ride: 'a', side: 'after' },
      { ride: 'b', side: 'during' },
      { ride: 'c', side: 'after', wind: 'gale', tempC: 90 },
    ])
    expect(runs).toEqual([
      { ride: 'a', side: 'before', wind: 'calm', tempC: 13, note: '' },
      { ride: 'c', side: 'after', wind: null, tempC: null, note: '' },
    ])
  })
  it('writes the protocol with the target', () => {
    expect(protocolSteps({ kind: 'loop', pacing: 'power', target: 230 })[1]).toContain('at 230 W')
    expect(protocolSteps({ kind: 'climb' })[0]).toContain('climb')
  })
})

describe('runCandidates', () => {
  it('puts rides either side of the change, inside the window, on the bike, outdoors only', () => {
    const rides = [
      ride('2026-10-20'), ride('2026-11-05'), ride('2026-11-01'), ride('2026-08-01'),
      ride('2026-10-21', { bikeId: 'b2' }), ride('2026-10-22', { indoor: true }),
    ]
    const c = runCandidates(change, rides)
    expect(c.map(x => [x.date, x.side])).toEqual([['2026-11-05', 'after'], ['2026-10-20', 'before']])
  })
  it('a new bike: other bikes before, this one after', () => {
    const rides = [ride('2026-10-20', { bikeId: 'b2' }), ride('2026-10-21'), ride('2026-11-03')]
    const c = runCandidates({ ...change, kind: 'bike' }, rides)
    expect(c.map(x => x.side)).toEqual(['after', 'before'])
    expect(c[1].date).toBe('2026-10-20')
  })
  it('once a run is ticked, marks rides that look like the course', () => {
    const a = ride('2026-10-20'), b = ride('2026-10-25', { km: 35 }), c = ride('2026-11-04', { km: 20.4 })
    const out = runCandidates(change, [a, b, c], [{ ride: a.id, side: 'before' }])
    expect(out.find(x => x.id === b.id).likeCourse).toBe(false)
    expect(out.find(x => x.id === c.id).likeCourse).toBe(true)
    expect(out.find(x => x.id === a.id).picked).toBe(true)
  })
  it('sideOf keeps the change day and anything past 8 weeks out', () => {
    expect(sideOf('2026-11-01', '2026-11-01')).toBeNull()
    expect(sideOf('2026-12-27', '2026-11-01')).toBe('after')
    expect(sideOf('2026-12-28', '2026-11-01')).toBeNull()
  })
  it('matchesCourse allows 5% on distance and 20 m or 25% on climbing', () => {
    const shape = { km: 20, climbM: 50 }
    expect(matchesCourse({ km: 20.9, climbM: 65 }, shape)).toBe(true)
    expect(matchesCourse({ km: 21.2, climbM: 50 }, shape)).toBe(false)
    expect(matchesCourse({ km: 20, climbM: 75 }, shape)).toBe(false)
  })
})

describe('testResult', () => {
  const test = (pairs, course = { kind: 'loop', pacing: 'power', target: 220 }) => {
    const rides = pairs.map(([date, opts]) => ride(date, opts))
    const runs = rides.map((r, i) => ({ ride: r.id, side: r.date < change.date ? 'before' : 'after', ...(pairs[i][2] ?? {}) }))
    return { result: testResult({ course, runs }, rides), rides }
  }

  it('waits for 2 runs each side', () => {
    const { result } = test([['2026-10-20', {}], ['2026-10-22', {}], ['2026-11-04', {}]])
    expect(result.status).toBe('running')
    expect(result.count).toEqual({ before: 2, after: 1 })
    expect(testResult({ runs: [] }, []).status).toBe('empty')
  })

  it('finds a clear gain at the same power', () => {
    const { result } = test([
      ['2026-10-20', { min: 40 }], ['2026-10-22', { min: 40.1 }], ['2026-10-24', { min: 39.9 }],
      ['2026-11-04', { min: 38.5 }], ['2026-11-06', { min: 38.6 }], ['2026-11-08', { min: 38.4 }],
    ])
    expect(result.status).toBe('ready')
    expect(result.adjusted).toBe(true)
    expect(result.verdict).toBe('likely')
    expect(result.diffPct).toBeCloseTo(3.9, 1)
    expect(result.secondsSaved).toBeCloseTo(90, 0)
    expect(verdictText(result)).toContain('faster on this course at the same power')
  })

  it('matches speed to the same power (cube rule on a loop)', () => {
    // After: 8% more power and about 2.6% more speed (1.08^(1/3)): the change did nothing.
    const fast = 40 / 1.08 ** (1 / 3)
    const { result } = test([
      ['2026-10-20', { min: 40 }], ['2026-10-22', { min: 40.2 }],
      ['2026-11-04', { min: fast, power: 237.6 }], ['2026-11-06', { min: fast + 0.2, power: 237.6 }],
    ])
    expect(result.verdict).toBe('none')
    expect(Math.abs(result.diffPct)).toBeLessThan(0.3)
  })

  it('without power on every run, uses speed as ridden and says so', () => {
    const { result } = test([
      ['2026-10-20', { power: null }], ['2026-10-22', { power: null }],
      ['2026-11-04', {}], ['2026-11-06', {}],
    ], { kind: 'loop', pacing: 'hr' })
    expect(result.adjusted).toBe(false)
    expect(result.notes.join(' ')).toContain('as ridden')
  })

  it('leaves out windy runs and missing rides, flags off-course runs and temperature', () => {
    const { result } = test([
      ['2026-10-20', {}, { tempC: 5 }], ['2026-10-22', {}, { tempC: 6 }], ['2026-10-23', {}, { wind: 'strong' }],
      ['2026-11-04', {}, { tempC: 18 }], ['2026-11-06', { km: 30, min: 60 }, { tempC: 17 }],
    ])
    const text = result.notes.join(' ')
    expect(text).toContain('strong wind')
    expect(text).toContain("doesn't match")
    expect(text).toContain('6 °C before and 18 °C after')
    expect(result.count).toEqual({ before: 2, after: 2 })
    const gone = testResult({ runs: [{ ride: 'upload_x', side: 'before' }] }, [])
    expect(gone.notes[0]).toContain("isn't in your saved rides")
  })

  it('never reads identical runs as certainty: a noise floor', () => {
    const { result } = test([['2026-10-20', {}], ['2026-10-22', {}], ['2026-11-04', { min: 39.9 }], ['2026-11-06', { min: 39.9 }]])
    expect(result.verdict).not.toBe('likely')
    expect(TEST.NOISE_FLOOR).toBeGreaterThan(0)
  })
})
