import { describe, it, expect } from 'vitest'
import { cleanCategories, categoryBadges, cleanLicense } from './raceCategories'

describe('race categories', () => {
  it('keeps only known disciplines and categories', () => {
    expect(cleanCategories({ road: '1', cx: 2, mtb: '5', bmx: '1', track: '' })).toEqual({ road: '1', cx: '2' })
    expect(cleanCategories(null)).toEqual({})
    expect(cleanCategories(['1'])).toEqual({})
  })

  it('labels badges in a fixed order', () => {
    expect(categoryBadges({ cx: '2', road: '1' })).toEqual(['Cat 1 Road', 'Cat 2 CX'])
    expect(categoryBadges({ mtb: 'Pro' })).toEqual(['Pro MTB'])
    expect(categoryBadges({})).toEqual([])
  })

  it('cleans a license number', () => {
    expect(cleanLicense(' 123-456 ')).toBe('123456')
    expect(cleanLicense('')).toBeNull()
    expect(cleanLicense(null)).toBeNull()
  })
})
