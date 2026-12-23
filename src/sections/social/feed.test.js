import { describe, expect, it } from 'vitest'
import { feedByDay, feedItem, feedText, mergeFeed, reactionSummary, rideStats, rideSubline, rideTime, timeAgo, toggleReaction } from './feed'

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

  const ride = (over = {}) => ({
    id: 'r1', at: '2026-12-19T15:00:00Z', source: 'upload', indoor: false, groups: ['Tuesday crew'], friend: true,
    movingS: 5400, distanceM: 42000, climbM: 610, avgPower: null, avgHr: null, tss: null, ...over,
  })

  it('shows a ride’s numbers in the rider’s units, only what was shared', () => {
    expect(rideTime(5400)).toBe('1h 30m')
    expect(rideTime(2700)).toBe('45m')
    expect(rideStats(ride(), 'metric').map(s => `${s.label} ${s.value}${s.unit}`))
      .toEqual(['Distance 42km', 'Moving time 1h 30m', 'Climbing 610m', 'Avg speed 28km/h'])
    expect(rideStats(ride(), 'imperial').map(s => s.value)).toEqual(['26.1', '1h 30m', '2,001', '17.4'])
    expect(rideStats(ride({ indoor: true, avgPower: 214.4, avgHr: 148, tss: 68.2 }), 'metric').map(s => s.label))
      .toEqual(['Distance', 'Time', 'TSS', 'Avg power', 'Heart rate'])
    expect(rideSubline(ride())).toBe('Uploaded file · Tuesday crew · Friend')
  })

  it('puts rides and events together, holding events older than the rides loaded so far', () => {
    const events = [feedItem(row({ kind: 'event', item_key: 'e1', at: '2026-12-20T10:00:00Z' })),
      feedItem(row({ kind: 'event', item_key: 'e2', at: '2026-12-10T10:00:00Z' })), feedItem(row())]
    expect(mergeFeed(events, [ride()], true).map(i => i.key)).toEqual(['ride:r1', 'e1'])
    expect(mergeFeed(events, [ride()], false).map(i => i.key)).toEqual(['ride:r1', 'e1', 'e2'])
  })

  it('words events, answers and races', () => {
    const ev = feedItem(row({ kind: 'event', detail: { title: 'Tuesday hammer', startsAt: '2026-12-22T14:00:00Z' } }))
    expect(feedText(ev, 'en-US')).toMatchObject({ action: 'posted', what: 'Tuesday hammer' })
    const going = feedItem(row({ kind: 'rsvp', detail: { title: 'Tuesday hammer', status: 'going' } }))
    expect(feedText(going).action).toBe('is going to')
    expect(feedText(feedItem(row({ kind: 'rsvp', detail: { title: 'x', status: 'maybe' } }))).action).toBe('might go to')
    const race = feedItem(row({ kind: 'race', detail: { name: 'Valley RR', date: '2027-04-10', priority: 'A' } }))
    expect(feedText(race, 'en-US')).toMatchObject({ action: 'is racing', what: 'Valley RR' })
    expect(feedText(race, 'en-US').note).toMatch(/^A race · /)
  })

  it('tells time since', () => {
    const now = new Date('2026-12-19T16:00:00Z').getTime()
    expect(timeAgo('2026-12-19T15:59:30Z', now)).toBe('just now')
    expect(timeAgo('2026-12-19T15:40:00Z', now)).toBe('20m ago')
    expect(timeAgo('2026-12-19T13:00:00Z', now)).toBe('3h ago')
    const older = timeAgo('2026-12-15T10:00:00Z', now, 'en-US')
    expect(older).toBe(new Date('2026-12-15T10:00:00Z').toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))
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
