import { describe, expect, it } from 'vitest'
import { feedByDay, mergeFeed, rideStats, rideSubline, rideTime, timeAgo } from './feed'

const post = (key, at, kind = 'event') => ({ key, at, kind })

describe('feed', () => {
  const ride = (over = {}) => ({
    id: 'r1', at: '2026-12-19T15:00:00Z', source: 'upload', indoor: false, friend: true,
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
    expect(rideSubline(ride())).toBe('Uploaded file · Following')
  })

  it('puts rides and posts together, holding posts older than the rides loaded so far', () => {
    const posts = [post('e1', '2026-12-20T10:00:00Z'), post('e2', '2026-12-10T10:00:00Z')]
    expect(mergeFeed(posts, [ride()], true).map(i => i.key)).toEqual(['ride:r1', 'e1'])
    expect(mergeFeed(posts, [ride()], false).map(i => i.key)).toEqual(['ride:r1', 'e1', 'e2'])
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
      post('a', new Date(2026, 11, 17, 9).toISOString()), post('b', new Date(2026, 11, 19, 9).toISOString()),
      post('c', new Date(2026, 11, 18, 9).toISOString()), post('d', new Date(2026, 11, 19, 11).toISOString()),
    ]
    const days = feedByDay(items, today)
    expect(days.map(d => d.title).slice(0, 2)).toEqual(['Today', 'Yesterday'])
    expect(days[0].items.map(i => i.key)).toEqual(['d', 'b'])
    expect(days).toHaveLength(3)
  })
})
