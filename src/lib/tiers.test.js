import { describe, it, expect } from 'vitest'
import { currentTier, inForce, atLeast, tierLine, TIERS } from './tiers'

const NOW = Date.parse('2026-12-17T12:00:00Z')
const row = (tier, source, starts_at, ends_at = null) => ({ tier, source, starts_at, ends_at })

describe('which tier a rider is on (CIQ-157)', () => {
  it('is Free with no grant, or only ended or future ones', () => {
    expect(currentTier([], NOW)).toEqual({ tier: 'free', name: 'Free', source: null, endsAt: null })
    expect(currentTier(null, NOW).tier).toBe('free')
    expect(currentTier([row('peak', 'beta', '2026-01-01', '2026-12-01')], NOW).tier).toBe('free')
    expect(currentTier([row('base', 'billing', '2027-01-01')], NOW).tier).toBe('free')
  })

  it('takes the highest grant in force, and the longer one at the same tier', () => {
    const rows = [row('base', 'billing', '2026-12-01', '2027-01-01'), row('peak', 'beta', '2026-11-01', '2027-03-31T00:00:00Z')]
    expect(currentTier(rows, NOW)).toMatchObject({ tier: 'peak', name: 'Peak', source: 'beta', endsAt: '2027-03-31T00:00:00Z' })
    const same = [row('base', 'beta', '2026-11-01', '2027-03-31'), row('base', 'owner', '2026-11-01')]
    expect(currentTier(same, NOW)).toMatchObject({ tier: 'base', source: 'owner', endsAt: null })
  })

  it('falls back to Free the moment a grant ends, keeping the row', () => {
    const rows = [row('base', 'beta', '2026-11-01', '2026-12-17T12:00:00Z')]
    expect(inForce(rows[0], NOW - 1)).toBe(true)
    expect(inForce(rows[0], NOW)).toBe(false)
    expect(currentTier(rows, NOW).tier).toBe('free')
    expect(rows).toHaveLength(1)
  })

  it('ignores a tier it does not know, and orders the tiers', () => {
    expect(currentTier([row('gold', 'owner', '2026-01-01')], NOW).tier).toBe('free')
    expect(TIERS.map(t => t.key)).toEqual(['free', 'base', 'peak'])
    expect(atLeast('peak', 'base')).toBe(true)
    expect(atLeast('free', 'base')).toBe(false)
    expect(atLeast(undefined, 'free')).toBe(true)
  })

  it('says where the tier comes from and until when', () => {
    expect(tierLine({ source: 'beta', endsAt: '2027-03-31T12:00:00Z' })).toBe('Beta grant until March 31, 2027')
    expect(tierLine({ source: 'billing', endsAt: null })).toBe('Paid plan')
    expect(tierLine({ source: null })).toBe(null)
  })
})
