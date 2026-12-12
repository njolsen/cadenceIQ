import { describe, it, expect } from 'vitest'
import { stravaActivityUrl } from './strava'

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
