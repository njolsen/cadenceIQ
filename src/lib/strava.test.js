import { describe, it, expect } from 'vitest'
import { stravaActivityUrl, stravaActivityId, effortBadges, segmentTime, segmentLine, segmentUrl, segmentsSummary, ridesToSend, CATCH_UP } from './strava'

describe('stravaActivityUrl', () => {
  it('links a Strava ride to its activity', () => {
    expect(stravaActivityUrl({ id: 'strava_123', source: 'strava' })).toBe('https://www.strava.com/activities/123')
  })
  it('finds the Strava copy folded into a ride from another source', () => {
    expect(stravaActivityUrl({ id: 'zwift_9', merged_ids: ['whoop_x', 'strava_456'] })).toBe('https://www.strava.com/activities/456')
  })
  it('gives nothing for rides Strava never had', () => {
    expect(stravaActivityUrl({ id: 'upload_17', merged_ids: ['whoop_1'] })).toBeNull()
    expect(stravaActivityUrl({ id: 'strava_abc' })).toBeNull()
    expect(stravaActivityUrl(null)).toBeNull()
  })
})

describe('Strava segments (CIQ-117)', () => {
  it('finds the Strava id behind a merged ride', () => {
    expect(stravaActivityId({ id: 'garmin_1', merged_ids: ['strava_77'] })).toBe('77')
    expect(stravaActivityId({ id: 'zwift_1' })).toBeNull()
  })

  it('badges the best overall by the rider’s name for it', () => {
    expect(effortBadges({ komRank: 1, prRank: 1 }, 'QOM')).toEqual([{ kind: 'crown', label: 'QOM' }, { kind: 'pr', label: 'PR' }])
    expect(effortBadges({ komRank: 1 }, null)).toEqual([{ kind: 'crown', label: 'KOM / QOM' }])
    expect(effortBadges({ komRank: 2 })[0].label).toBe('2nd overall')
    expect(effortBadges({ komRank: 3 })[0].label).toBe('3rd overall')
    expect(effortBadges({ komRank: 10 })[0].label).toBe('10th overall')
    expect(effortBadges({ prRank: 3, localLegend: true }).map(b => b.label)).toEqual(['3rd best', 'Local Legend'])
  })

  it('writes times and segment lines', () => {
    expect(segmentTime(75)).toBe('1:15')
    expect(segmentTime(3725)).toBe('1:02:05')
    expect(segmentTime(null)).toBe('')
    expect(segmentLine({ distanceM: 1200, grade: 5.14 }, 'metric')).toBe('1.2 km · 5.1%')
    expect(segmentLine({ distanceM: 1609.344, grade: null }, 'imperial')).toBe('1.00 mi')
    expect(segmentUrl({ segmentId: '9' })).toBe('https://www.strava.com/segments/9')
  })

  it('sums a ride up', () => {
    expect(segmentsSummary({ efforts: [{ prRank: 1 }, { prRank: 1, komRank: 4 }], segmentCount: 14 })).toBe('2 PRs and 1 top 10 of 14 segments')
    expect(segmentsSummary({ efforts: [{ prRank: 2 }], segmentCount: 1 })).toBe('1 notable effort of 1 segment')
    expect(segmentsSummary({ efforts: [], segmentCount: 6 })).toBe('No PRs or top 10s on 6 segments')
    expect(segmentsSummary({ efforts: [], segmentCount: 0 })).toBe('No segments on this ride')
  })
})

describe('ridesToSend (CIQ-210)', () => {
  const nowMs = Date.parse('2026-12-20T23:00:00Z')
  const row = (id, start, mins) => ({ external_id: id, start_time: start, moving_time_s: mins * 60 })
  it('sends the last week\'s real rides once a day', () => {
    const rows = [row('a', '2026-12-20T20:03:15Z', 120), row('b', '2026-12-20T19:19:47Z', 2), row('c', '2026-12-10T10:00:00Z', 90)]
    expect(ridesToSend(rows, { nowMs, today: '2026-12-20' }).map(r => r.external_id)).toEqual(['a'])
    expect(ridesToSend(rows, { nowMs, today: '2026-12-20', tried: { a: '2026-12-20' } })).toEqual([])
    expect(ridesToSend(rows, { nowMs, today: '2026-12-21', tried: { a: '2026-12-20' } })).toHaveLength(1)
    expect(CATCH_UP.MIN_SECONDS).toBe(600)
  })
  it('leaves out a ride Strava already has from another device', () => {
    const rows = [row('a', '2026-12-20T20:03:15Z', 120)]
    const garmin = { start_time: '2026-12-20T20:02:00Z', moving_time_s: 7100, elapsed_time_s: 7300 }
    expect(ridesToSend(rows, { nowMs, today: '2026-12-20', onStrava: [garmin] })).toEqual([])
    const morning = { start_time: '2026-12-20T14:00:00Z', moving_time_s: 3600 }
    expect(ridesToSend(rows, { nowMs, today: '2026-12-20', onStrava: [morning] })).toHaveLength(1)
  })
})
