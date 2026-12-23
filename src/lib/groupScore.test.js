import { describe, expect, it } from 'vitest'
import { scoreRide, scoringWindow, isFinal, timeSegment, timeText, SCORE } from './groupScore'
import { encodeRoute } from './route'

// A road heading north from 40, -105: one point every 0.0001° (11.132 m).
const STEP = 0.0001
const north = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => [40 + (from + i) * STEP, -105])
const segment = encodeRoute(north(100, 200)) // 1113 m
const window = { from: 0, to: 100000 }
// Riding it at one step a second, `start` seconds in.
const ride = (from, to, { start = 1000, perStep = 1, lon = -105 } = {}) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ t: start + i * perStep, lat: 40 + (from + i) * STEP, lon }))

describe('timeSegment', () => {
  it('times a ride from the line to the line', () => {
    expect(timeSegment(ride(0, 300), segment, window).elapsedS).toBeCloseTo(100, 0)
    expect(timeSegment(ride(0, 300, { perStep: 0.5 }), segment, window).elapsedS).toBeCloseTo(50, 0)
  })
  it('gives nothing for the other direction, a different road or half a segment', () => {
    const back = ride(0, 300).map((p, i, all) => ({ ...all[all.length - 1 - i], t: p.t }))
    expect(timeSegment(back, segment, window)).toBeNull()
    expect(timeSegment(ride(0, 300, { lon: -105.01 }), segment, window)).toBeNull()
    expect(timeSegment(ride(0, 150), segment, window)).toBeNull()
  })
  it('gives nothing for a shortcut between the two lines', () => {
    const detour = ride(0, 300).map(p => (p.lat > 40.012 && p.lat < 40.018 ? { ...p, lon: -105.004 } : p))
    expect(timeSegment(detour, segment, window)).toBeNull()
  })
  it('leaves out waiting at the start line', () => {
    const points = [
      ...ride(0, 99),
      ...Array.from({ length: 120 }, (_, i) => ({ t: 1100 + i, lat: 40 + 99.5 * STEP + (i % 2) * STEP, lon: -105 })),
      ...ride(101, 300, { start: 1220 }),
    ]
    expect(timeSegment(points, segment, window).elapsedS).toBeLessThan(110)
  })
  it('takes the first time through, inside the window', () => {
    const twice = [...ride(0, 300), ...ride(0, 300, { start: 5000, perStep: 0.6 })]
    expect(timeSegment(twice, segment, window).elapsedS).toBeCloseTo(100, 0)
    expect(timeSegment(twice, segment, { from: 4000, to: 6000 }).elapsedS).toBeCloseTo(60, 0)
    expect(timeSegment(ride(0, 300), segment, { from: 4000, to: 6000 })).toBeNull()
  })
  it('refuses a speed no bike does', () => {
    expect(timeSegment(ride(0, 300, { perStep: 0.3 }), segment, window)).toBeNull()
  })
})

describe('scoreRide', () => {
  const segments = [{ id: 'a' }, { id: 'b' }]
  const t = (segmentId, userId, elapsedS) => ({ segmentId, userId, elapsedS })
  const times = [t('a', 'sam', 60), t('a', 'jo', 62), t('a', 'lee', 63), t('a', 'kim', 70), t('b', 'jo', 100), t('b', 'sam', 101)]

  it('scores the top three of each segment and the ride', () => {
    const r = scoreRide({ segments, times })
    expect(r.segments[0].ranking.map(x => x.points)).toEqual([5, 3, 1, 0])
    expect(r.standings.map(x => [x.userId, x.points, x.place, x.scoreboard])).toEqual([
      ['sam', 8, 1, 10], ['jo', 8, 1, 10], ['lee', 1, 3, 3], ['kim', 0, 4, 0],
    ])
  })
  it('shares a place on equal times and skips the next', () => {
    const r = scoreRide({ segments: [{ id: 'a' }], times: [t('a', 'x', 60), t('a', 'y', 60), t('a', 'z', 61)] })
    expect(r.segments[0].ranking.map(x => [x.place, x.points])).toEqual([[1, 5], [1, 5], [3, 1]])
  })
  it('gives nothing for a voided segment', () => {
    const r = scoreRide({ segments, times, voided: ['a'] })
    expect(r.segments[0].voided).toBe(true)
    expect(r.standings[0]).toMatchObject({ userId: 'jo', points: 5, scoreboard: 10 })
  })
  it('gives no scoreboard points to a lone rider', () => {
    expect(scoreRide({ segments, times: [t('a', 'sam', 60)] }).standings[0].scoreboard).toBe(0)
  })
})

describe('deadline and words', () => {
  it('knows the window and when results are final', () => {
    const start = '2026-12-19T15:00:00Z'
    const w = scoringWindow(start)
    expect(w.to - w.from).toBe(SCORE.LATE_H * 3600 + SCORE.EARLY_MIN * 60)
    expect(isFinal(start, Date.parse('2026-12-22T14:00:00Z'))).toBe(false)
    expect(isFinal(start, Date.parse('2026-12-22T16:00:00Z'))).toBe(true)
  })
  it('writes times', () => {
    expect(timeText(247.3)).toBe('4:07.3')
    expect(timeText(59.96)).toBe('1:00.0')
    expect(timeText(3729)).toBe('1:02:09')
  })
})
