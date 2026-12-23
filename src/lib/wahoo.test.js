import { describe, it, expect } from 'vitest'
import { fromWahoo, wahooLabel, usesWahoo, WAHOO_ACCOUNT_URL, WAHOO_URL } from './wahoo'
import { sourcesLabel, exportRow } from './garmin'

describe('Wahoo attribution (CIQ-255)', () => {
  it('labels a Wahoo ride Wahoo, alone or merged', () => {
    expect(wahooLabel({ source: 'wahoo' })).toBe('Wahoo')
    expect(wahooLabel({ source: 'strava', sources: ['strava', 'wahoo'] })).toBe('Wahoo')
    expect(wahooLabel({ source: 'garmin' })).toBeNull()
    expect(fromWahoo(null)).toBe(false)
  })

  it('names Wahoo as a source, never the raw key', () => {
    expect(sourcesLabel({ source: 'wahoo' })).toBe('Wahoo')
    expect(sourcesLabel({ source: 'wahoo', sources: ['wahoo', 'strava'] })).toBe('Wahoo + Strava')
  })

  it('finds Wahoo rides in a list or a day map', () => {
    expect(usesWahoo([{ source: 'zwift' }])).toBe(false)
    expect(usesWahoo({ '2026-12-01': [{ source: 'garmin' }], '2026-12-02': [{ source: 'wahoo' }] })).toBe(true)
    expect(usesWahoo(undefined)).toBe(false)
  })

  it('adds the attribution to Wahoo rows in the data export', () => {
    expect(exportRow({ source: 'wahoo', id: 1 })).toEqual({ source: 'wahoo', id: 1, attribution: 'Wahoo' })
    expect(exportRow({ source: 'zwift', id: 2 })).toEqual({ source: 'zwift', id: 2 })
  })

  it('links only to Wahoo over https', () => {
    for (const url of [WAHOO_URL, WAHOO_ACCOUNT_URL]) expect(new URL(url).origin).toBe('https://www.wahoofitness.com')
  })
})
