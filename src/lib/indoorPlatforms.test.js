import { describe, it, expect } from 'vitest'
import { platformFromFit, platformFromText, platformOf, platformName } from './indoorPlatforms.js'

describe('indoor platforms', () => {
  it('reads a .fit file\'s manufacturer', () => {
    expect(platformFromFit('zwift')).toBe('zwift')
    expect(platformFromFit('mywhoosh')).toBe('mywhoosh')
    expect(platformFromFit('virtualtraining')).toBe('rouvy')
    expect(platformFromFit('garmin')).toBeNull()
    expect(platformFromFit(undefined)).toBeNull()
    expect(platformFromFit(331)).toBeNull() // an unknown number is not guessed
  })

  it('finds a platform in device and file names', () => {
    expect(platformFromText('MyWhoosh')).toBe('mywhoosh')
    expect(platformFromText(null, 'MyWhoosh_2026-12-01.fit')).toBe('mywhoosh')
    expect(platformFromText('ROUVY')).toBe('rouvy')
    expect(platformFromText('zwift-activity-1234.fit')).toBe('zwift')
    expect(platformFromText('Garmin Edge 840', 'garmin_push_123')).toBeNull()
    expect(platformFromText('', undefined)).toBeNull()
  })

  it('names the platform of a ride', () => {
    expect(platformOf({ source: 'zwift' })).toBe('zwift')
    expect(platformOf({ source: 'strava', device: 'Rouvy' })).toBe('rouvy')
    expect(platformOf({ source: 'garmin', device: 'Edge 840' })).toBeNull()
    // CIQ-128: Garmin's virtual ride naming no platform is Zwift's; a trainer ride on the Edge isn't.
    expect(platformOf({ source: 'garmin', sport_type: 'virtual_ride' })).toBe('zwift')
    expect(platformOf({ source: 'garmin', sport_type: 'virtual_ride', device: 'Rouvy' })).toBe('rouvy')
    expect(platformOf({ source: 'garmin', sport_type: 'indoor_cycling', device: 'Edge 840' })).toBeNull()
    expect(platformOf({ source: 'strava', sport_type: 'virtual_ride' })).toBeNull()
    expect(platformOf(null)).toBeNull()
    expect(platformName('mywhoosh')).toBe('MyWhoosh')
    expect(platformName('nope')).toBeNull()
  })
})
