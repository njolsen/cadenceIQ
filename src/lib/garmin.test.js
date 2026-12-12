import { describe, it, expect } from 'vitest'
import { fromGarmin, garminLabel, usesGarmin, sourcesLabel, exportRow, GARMIN_DERIVED } from './garmin'

describe('Garmin attribution (CIQ-114)', () => {
  it('labels a Garmin ride with its device, or just Garmin', () => {
    expect(garminLabel({ source: 'garmin', device: 'Edge 840' })).toBe('Garmin Edge 840')
    expect(garminLabel({ source: 'garmin' })).toBe('Garmin')
    expect(garminLabel({ source: 'strava' })).toBeNull()
  })

  it('counts a merged ride with a Garmin copy as Garmin data', () => {
    const merged = { source: 'zwift', sources: ['zwift', 'garmin'], device: 'Edge 540' }
    expect(fromGarmin(merged)).toBe(true)
    expect(garminLabel(merged)).toBe('Garmin Edge 540')
    expect(sourcesLabel(merged)).toBe('Zwift + Garmin Edge 540')
  })

  it('names an indoor ride from Strava as Zwift through Strava (CIQ-120)', () => {
    expect(sourcesLabel({ source: 'strava', sport_type: 'virtual_ride' })).toBe('Zwift (via Strava)')
    expect(sourcesLabel({ source: 'strava', sport_type: 'ride' })).toBe('Strava')
  })

  it('finds Garmin rides in a list or a day map', () => {
    expect(usesGarmin([{ source: 'zwift' }])).toBe(false)
    expect(usesGarmin({ '2026-12-01': [{ source: 'strava' }], '2026-12-02': [{ source: 'garmin' }] })).toBe(true)
    expect(usesGarmin(null)).toBe(false)
  })

  it('keeps the attribution beside Garmin rows in the export', () => {
    expect(exportRow({ source: 'garmin', device: 'Edge 1050' }).attribution).toBe('Garmin Edge 1050')
    expect(exportRow({ source: 'strava' })).not.toHaveProperty('attribution')
  })

  it('uses Garmin\'s wording for derived insights', () => {
    expect(GARMIN_DERIVED).toBe('Insights derived in part from Garmin device-sourced data.')
  })
})
