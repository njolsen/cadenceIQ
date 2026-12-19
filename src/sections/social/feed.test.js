import { describe, expect, it } from 'vitest'
import { dedupeRides, feedByDay, feedItem, feedText, reactionSummary, rideLine, rideTime, timeAgo, toggleReaction } from './feed'

const row = (over = {}) => ({
  item_key: 'ride:11111111-1111-4111-8111-111111111111', kind: 'ride', group_id: 'g1', group_name: 'Tuesday crew',
  user_id: 'u1', first_name: 'Sam', last_initial: 'K', avatar_url: null, at: '2026-12-19T15:00:00Z',
  detail: { movingS: 5400, distanceM: 42000, climbM: 610, indoor: false }, ...over,
})

describe('feed', () => {
  it('reads a row from group_feed()', () => {
    expect(feedItem(row())).toMatchObject({ key: row().item_key, kind: 'ride', groupName: 'Tuesday crew', firstName: 'Sam' })
    expect(feedItem(row({ detail: null, group_name: null })).detail).toEqual({})
  })

  it('says a ride in the rider’s units, without anything else', () => {
    expect(rideTime(5400)).toBe('1h 30m')
    expect(rideTime(2700)).toBe('45m')
    expect(rideLine(row().detail, 'metric')).toBe('1h 30m · 42 km · 610 m up')
    expect(rideLine(row().detail, 'imperial')).toBe('1h 30m · 26.1 mi · 2,001 ft up')
    expect(rideLine({ movingS: 3600, distanceM: 30000, climbM: 0, indoor: true }, 'metric')).toBe('1h 00m · 30 km · indoor')
    expect(feedText(feedItem(row()), 'metric').action).toBe('rode')
  })

  it('words events, answers and races', () => {
    const ev = feedItem(row({ kind: 'event', detail: { title: 'Tuesday hammer', startsAt: '2026-12-22T14:00:00Z' } }))
    expect(feedText(ev, 'metric', 'en-US')).toMatchObject({ action: 'posted', what: 'Tuesday hammer' })
    const going = feedItem(row({ kind: 'rsvp', detail: { title: 'Tuesday hammer', status: 'going' } }))
    expect(feedText(going).action).toBe('is going to')
    expect(feedText(feedItem(row({ kind: 'rsvp', detail: { title: 'x', status: 'maybe' } }))).action).toBe('might go to')
    const race = feedItem(row({ kind: 'race', detail: { name: 'Valley RR', date: '2027-04-10', priority: 'A' } }))
    expect(feedText(race, 'metric', 'en-US')).toMatchObject({ action: 'is racing', what: 'Valley RR' })
    expect(feedText(race, 'metric', 'en-US').note).toMatch(/^A race · /)
  })

  it('tells time since', () => {
    const now = new Date('2026-12-19T16:00:00Z').getTime()
    expect(timeAgo('2026-12-19T15:59:30Z', now)).toBe('just now')
    expect(timeAgo('2026-12-19T15:40:00Z', now)).toBe('20m ago')
    expect(timeAgo('2026-12-19T13:00:00Z', now)).toBe('3h ago')
    const older = timeAgo('2026-12-15T10:00:00Z', now, 'en-US')
    expect(older).toBe(new Date('2026-12-15T10:00:00Z').toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))
  })

  it('shows a ride saved twice once', () => {
    const a = feedItem(row())
    const b = feedItem(row({ item_key: 'ride:2', at: '2026-12-19T15:05:00Z' }))
    const other = feedItem(row({ item_key: 'ride:3', user_id: 'u2', at: '2026-12-19T15:05:00Z' }))
    const later = feedItem(row({ item_key: 'ride:4', at: '2026-12-19T18:00:00Z' }))
    expect(dedupeRides([a, b, other, later]).map(i => i.key)).toEqual(['ride:11111111-1111-4111-8111-111111111111', 'ride:3', 'ride:4'])
  })

  it('groups by day, newest first', () => {
    const today = new Date(2026, 11, 19, 18)
    const items = [
      feedItem(row({ at: new Date(2026, 11, 17, 9).toISOString(), item_key: 'a' })),
      feedItem(row({ at: new Date(2026, 11, 19, 9).toISOString(), item_key: 'b' })),
      feedItem(row({ at: new Date(2026, 11, 18, 9).toISOString(), item_key: 'c' })),
      feedItem(row({ at: new Date(2026, 11, 19, 11).toISOString(), item_key: 'd' })),
    ]
    const days = feedByDay(items, today)
    expect(days.map(d => d.title).slice(0, 2)).toEqual(['Today', 'Yesterday'])
    expect(days[0].items.map(i => i.key)).toEqual(['d', 'b'])
    expect(days).toHaveLength(3)
  })

  it('counts reactions and the rider’s own, and toggles them', () => {
    const s = reactionSummary([
      { item_key: 'k', user_id: 'me', kind: 'fire' }, { item_key: 'k', user_id: 'u2', kind: 'fire' },
      { item_key: 'k', user_id: 'u2', kind: 'nice' },
    ], 'me')
    expect(s.k.fire).toEqual({ count: 2, mine: true })
    expect(s.k.nice).toEqual({ count: 1, mine: false })
    expect(toggleReaction(s, 'k', 'fire').k.fire).toEqual({ count: 1, mine: false })
    expect(toggleReaction(s, 'k', 'nice').k.nice).toEqual({ count: 2, mine: true })
    expect(toggleReaction({}, 'new', 'cheer').new.cheer).toEqual({ count: 1, mine: true })
  })
})
