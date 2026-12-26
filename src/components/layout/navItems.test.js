import { describe, expect, it } from 'vitest'
import { NAV_ITEMS, pageTitle } from './navItems.js'

describe('pageTitle (CIQ-306)', () => {
  it('names each main page', () => {
    expect(pageTitle('/athlete')).toBe('Athlete')
    expect(pageTitle('/social')).toBe('Social')
    expect(pageTitle('/equipment')).toBe('My Garage')
  })
  it('names a page below one', () => expect(pageTitle('/social/ride')).toBe('Social'))
  it('says nothing for another path', () => {
    expect(pageTitle('/account')).toBe('')
    expect(pageTitle('/athletes')).toBe('')
  })
  it('gives each page a short tab label', () => {
    expect(NAV_ITEMS.map(i => i.short)).toEqual(['Athlete', 'Social', 'Garage'])
  })
})
