import { describe, it, expect } from 'vitest'
import { stravaActivityUrl, stravaActivityId, effortBadges, segmentTime, segmentLine, segmentUrl, segmentsSummary } from './strava'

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
