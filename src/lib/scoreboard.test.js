import { describe, expect, it } from 'vitest'
import { buildScoreboard } from './scoreboard'

const now = Date.parse('2026-12-23T12:00:00Z')
const ride = (id, startsAt) => ({ id, title: id, startsAt, segments: [{ id: `${id}-s`, voided: false }] })
const t = (eventId, userId, elapsedS) => ({ eventId, segmentId: `${eventId}-s`, userId, elapsedS })
const events = [
  ride('a', '2026-12-05T15:00:00Z'), ride('b', '2026-12-12T15:00:00Z'),
  ride('old', '2025-06-01T15:00:00Z'), ride('open', '2026-12-22T15:00:00Z'),
]
const times = [
  t('a', 'sam', 60), t('a', 'jo', 61), t('b', 'jo', 60), t('b', 'sam', 62),
  t('old', 'jo', 60), t('old', 'sam', 61), t('open', 'sam', 50), t('open', 'jo', 55),
]
const all = { events, times, optedIn: new Set(['sam', 'jo']), now }
const table = r => r.rows.map(x => [x.userId, x.points, x.wins, x.place])

describe('buildScoreboard', () => {
  it('adds up finished rides in a season, and leaves open ones out', () => {
    const r = buildScoreboard({ ...all, season: 2026 })
    expect(table(r)).toEqual([['sam', 16, 1, 1], ['jo', 16, 1, 1]])
    expect(r.open.map(e => e.id)).toEqual(['open'])
    expect(r.seasons).toEqual([2026, 2025])
  })
  it('takes all time', () => {
    expect(table(buildScoreboard(all))).toEqual([['jo', 26, 2, 1], ['sam', 22, 1, 2]])
  })
  it('shows only riders who opted in, keeping everyone’s places', () => {
    const r = buildScoreboard({ ...all, season: 2026, optedIn: new Set(['sam']) })
    expect(table(r)).toEqual([['sam', 16, 1, 1]])
    expect(r.rows[0].rides).toMatchObject([{ eventId: 'b', place: 2, points: 6 }, { eventId: 'a', place: 1, points: 10 }])
  })
})
