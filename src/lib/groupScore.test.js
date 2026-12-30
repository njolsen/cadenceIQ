import { describe, expect, it } from 'vitest'
import { previousBests, scoreRide, timeKey, scoringWindow, isFinal, routeShare, timeSegment, timeText, SCORE } from './groupScore'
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
      ['sam', 9, 1, 10], ['jo', 9, 1, 10], ['lee', 1, 3, 3], ['kim', 0, 4, 0],
    ])
  })
  it('shares a place on equal times and skips the next', () => {
    const r = scoreRide({ segments: [{ id: 'a' }], times: [t('a', 'x', 60), t('a', 'y', 60), t('a', 'z', 61)] })
    expect(r.segments[0].ranking.map(x => [x.place, x.points])).toEqual([[1, 5], [1, 5], [3, 1]])
  })
  it('adds a point for timing on every segment, and for each beaten best', () => {
    const bests = new Map([[timeKey('a', 'kim'), 71], [timeKey('a', 'lee'), 63], [timeKey('b', 'sam'), 105]])
    const r = scoreRide({ segments, times, bests })
    expect(r.standings.map(x => [x.userId, x.points, x.finishBonus, x.bestBonus])).toEqual([
      ['sam', 10, 1, 1], ['jo', 9, 1, 0], ['lee', 1, 0, 0], ['kim', 1, 0, 1],
    ])
    expect(r.segments[0].ranking.map(x => x.best)).toEqual([false, false, false, true])
  })
  it('leaves a removed time out, and gives its points to the next rider', () => {
    const r = scoreRide({ segments: [{ id: 'a' }], times, removed: new Set([timeKey('a', 'sam')]) })
    expect(r.segments[0].ranking.map(x => [x.userId, x.points])).toEqual([['jo', 5], ['lee', 3], ['kim', 1]])
    expect(r.segments[0].removed).toEqual([{ userId: 'sam', elapsedS: 60 }])
    expect(r.standings.map(x => x.userId)).not.toContain('sam')
  })
  it('takes a rider’s best from earlier rides only, without removed times', () => {
    const old = (eventId, elapsedS, startedAt) => ({ eventId, segmentId: 'a', userId: 'sam', elapsedS, startedAt })
    const history = [
      old('e1', 70, '2026-12-05T15:10:00Z'), old('e2', 65, '2026-12-12T15:10:00Z'),
      old('e0', 40, '2026-11-28T15:10:00Z'), old('now', 30, '2026-12-19T15:10:00Z'),
    ]
    const bests = previousBests(history, '2026-12-19T15:00:00Z', new Set([timeKey('e0', 'a', 'sam')]))
    expect([...bests]).toEqual([[timeKey('a', 'sam'), 65]])
  })
  it('gives nothing for a voided segment', () => {
    const r = scoreRide({ segments, times, voided: ['a'] })
    expect(r.segments[0].voided).toBe(true)
    expect(r.standings[0]).toMatchObject({ userId: 'jo', points: 6, scoreboard: 10 })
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

describe('a lapped route (CIQ-327)', () => {
  // Three laps of a north–south strip, going north on the west side and back on the east, a
  // little faster each lap. One point a second.
  const lap = [
    ...Array.from({ length: 100 }, (_, i) => [40 + i * 0.0001, -105]),
    ...Array.from({ length: 100 }, (_, i) => [40.01 - i * 0.0001, -104.998]),
  ]
  const route = encodeRoute([...lap, ...lap, ...lap, [40, -105]])
  const segment = encodeRoute(lap.slice(40, 61))
  const ride = []
  let t = 0
  for (const step of [1, 0.9, 0.8]) for (const [lat, lon] of lap) { ride.push({ t, lat, lon }); t += step }
  ride.push({ t, lat: 40, lon: -105 })
  const window = { from: 0, to: 1e6 }
  const lapM = 2 * 1112 + 2 * 170

  it('times the lap where the segment sits on the route', () => {
    expect(timeSegment(ride, segment, window).startedAt).toBeCloseTo(40, 0)
    const last = timeSegment(ride, segment, window, { route, startM: 2 * lapM + 445 })
    expect(last.startedAt).toBeCloseTo(412, 0)
    expect(last.elapsedS).toBeCloseTo(16, 0)
  })
  it('says how much of the route a ride followed', () => {
    expect(routeShare(ride, route, window)).toBeGreaterThan(0.95)
    expect(routeShare(ride.slice(0, 200), route, window)).toBeLessThan(0.6)
    expect(routeShare([], route, window)).toBe(0)
  })
})
