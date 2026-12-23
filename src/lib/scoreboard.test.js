import { describe, expect, it } from 'vitest'
import { buildScoreboard, memberKey } from './scoreboard'

const now = Date.parse('2026-12-23T12:00:00Z')
const ride = (id, groupId, startsAt) => ({ id, groupId, title: id, startsAt, segments: [{ id: `${id}-s`, voided: false }] })
const t = (eventId, userId, elapsedS) => ({ eventId, segmentId: `${eventId}-s`, userId, elapsedS })
const events = [
  ride('a', 'g1', '2026-12-05T15:00:00Z'), ride('b', 'g2', '2026-12-12T15:00:00Z'),
  ride('old', 'g1', '2025-06-01T15:00:00Z'), ride('open', 'g1', '2026-12-22T15:00:00Z'),
]
const times = [
  t('a', 'sam', 60), t('a', 'jo', 61), t('b', 'jo', 60), t('b', 'sam', 62),
  t('old', 'jo', 60), t('old', 'sam', 61), t('open', 'sam', 50), t('open', 'jo', 55),
]
const keys = ['g1:sam', 'g1:jo', 'g2:sam', 'g2:jo']
const all = { events, times, members: new Set(keys), optedIn: new Set(keys), now }
const table = r => r.rows.map(x => [x.userId, x.points, x.wins, x.place])

describe('buildScoreboard', () => {
  it('adds up finished rides in a season, and leaves open ones out', () => {
    const r = buildScoreboard({ ...all, season: 2026 })
    expect(table(r)).toEqual([['sam', 16, 1, 1], ['jo', 16, 1, 1]])
    expect(r.open.map(e => e.id)).toEqual(['open'])
    expect(r.seasons).toEqual([2026, 2025])
  })
  it('takes all time, or one group', () => {
    expect(table(buildScoreboard(all))).toEqual([['jo', 26, 2, 1], ['sam', 22, 1, 2]])
    expect(table(buildScoreboard({ ...all, groupId: 'g2' }))).toEqual([['jo', 10, 1, 1], ['sam', 6, 0, 2]])
  })
  it('shows a rider only where they opted in, keeping everyone’s places', () => {
    const r = buildScoreboard({ ...all, season: 2026, optedIn: new Set([memberKey('g2', 'sam')]) })
    expect(table(r)).toEqual([['sam', 6, 0, 1]])
    expect(r.rows[0].rides).toMatchObject([{ eventId: 'b', place: 2, points: 6 }])
  })
})
