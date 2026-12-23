import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { currentTier, inForce, atLeast, tierLine, TIERS, BETA, grantEnd, grantEndsOn, viewedTier, betaGrants, betaOn, upcomingGrant, upcomingLine, SOURCES, FEATURES, PRICES, includes, limitFor, tierFor, featureOf, ADMIN_TIER, unlockTier } from './tiers'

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

describe('beta grants and the owner\'s View as (CIQ-159)', () => {
  it('ends a grant at the end of its last day, and reads the day back', () => {
    expect(grantEnd(BETA.endsOn)).toBe('2027-08-31T23:59:59Z')
    expect(grantEndsOn('2027-08-31T23:59:59+00:00')).toBe('2027-08-31')
    expect(grantEndsOn(null)).toBe(null)
    expect(currentTier([{ tier: 'base', source: 'beta', ends_at: grantEnd('2027-08-31') }], Date.parse('2027-08-31T20:00:00Z')).tier).toBe('base')
    expect(currentTier([{ tier: 'base', source: 'beta', ends_at: grantEnd('2027-08-31') }], Date.parse('2027-09-01T00:00:00Z')).tier).toBe('free')
  })

  it('previews a tier only when one is picked', () => {
    const real = { tier: 'base', name: 'Base', source: 'beta', endsAt: '2027-08-31T23:59:59Z' }
    expect(viewedTier(real, null)).toBe(real)
    expect(viewedTier(real, 'nonsense')).toBe(real)
    expect(viewedTier(real, 'peak')).toEqual({ tier: 'peak', name: 'Peak', source: null, endsAt: null, preview: true })
  })
})

describe('what each tier includes (CIQ-156)', () => {
  const tiers = TIERS.map(t => t.key)
  const rank = v => (v === null ? Infinity : v)

  it('gives every feature a known tier, a unique key and a name', () => {
    expect(new Set(FEATURES.map(f => f.key)).size).toBe(FEATURES.length)
    for (const f of FEATURES) {
      expect(tiers).toContain(f.tier)
      expect(f.name.length).toBeGreaterThan(5)
    }
  })

  it('only grows limits from Free to Peak, and matches the tier a feature starts at', () => {
    for (const f of FEATURES.filter(f => f.limit)) {
      expect(Object.keys(f.limit).sort()).toEqual([...tiers].sort())
      expect(f.per).toBeTruthy()
      for (let i = 1; i < tiers.length; i++) expect(rank(f.limit[tiers[i]])).toBeGreaterThanOrEqual(rank(f.limit[tiers[i - 1]]))
      const first = tiers.find(t => f.limit[t] !== 0)
      expect(first).toBe(f.tier)
    }
  })

  it('keeps Free free of AI beyond the 3 questions a month', () => {
    const freeAi = FEATURES.filter(f => f.ai && includes('free', f.key))
    expect(freeAi.map(f => f.key)).toEqual(['coachChat'])
    expect(limitFor('free', 'coachChat')).toBe(3)
  })

  it('follows the owner\'s decisions of 2026-12-19', () => {
    expect(PRICES).toEqual({ free: null, base: { month: 12, year: 99 }, peak: { month: 22, year: 199 } })
    expect([limitFor('base', 'coachChat'), limitFor('peak', 'coachChat')]).toEqual([100, 150])
    for (const k of ['planBuilder', 'timeOff', 'social', 'connections']) expect(tierFor(k).key).toBe('free')
    for (const k of ['targetCtl', 'upgradeTest']) expect(tierFor(k).key).toBe('base')
  })

  it('is written up in docs/tiers.md', () => {
    const doc = readFileSync(new URL('../../docs/tiers.md', import.meta.url), 'utf8')
    for (const f of FEATURES) expect(doc).toContain(`| ${f.name}`)
    expect(doc).toContain('$12 a month or $99 a year')
    expect(doc).toContain('$22 a month or $199 a year')
  })

  it('answers includes / limitFor for each tier', () => {
    expect(includes('free', 'upgradeTest')).toBe(false)
    expect(includes('base', 'upgradeTest')).toBe(true)
    expect(includes('peak', 'upgradeTest')).toBe(true)
    expect(includes('free', 'aiPlans')).toBe(false)
    expect(limitFor('base', 'aiPlans')).toBe(2)
    expect(limitFor('peak', 'aiPlans')).toBe(null)
    expect(limitFor('free', 'garage')).toBe(2)
    expect(limitFor('base', 'garage')).toBe(null)
    expect(limitFor('base', 'overview')).toBe(null)
    expect(includes('base', 'nonsense')).toBe(false)
    expect(includes('peak', 'aiStory')).toBe(false) // removed with the old Overview (CIQ-258)
    expect(limitFor(undefined, 'coachChat')).toBe(3)
    expect(tierFor('nonsense')).toBe(null)
  })
})

describe('the thank-you year after the beta (CIQ-197)', () => {
  const [beta, thanks] = betaGrants('u1')

  it('gives every tester Base until the beta ends, then a year of Base with no gap', () => {
    expect(beta).toEqual({ user_id: 'u1', tier: 'base', source: 'beta', ends_at: '2027-08-31T23:59:59Z' })
    expect(thanks).toEqual({ user_id: 'u1', tier: 'base', source: 'thanks', starts_at: '2027-08-31T23:59:59Z', ends_at: '2028-08-31T23:59:59Z' })
    const rows = [{ ...beta, starts_at: '2026-12-19T00:00:00Z' }, thanks]
    expect(currentTier(rows, Date.parse('2027-08-31T23:59:58Z'))).toMatchObject({ tier: 'base', source: 'beta' })
    expect(currentTier(rows, Date.parse('2027-08-31T23:59:59Z'))).toMatchObject({ tier: 'base', source: 'thanks', endsAt: '2028-08-31T23:59:59Z' })
    expect(currentTier(rows, Date.parse('2028-09-01T00:00:00Z')).tier).toBe('free')
  })

  it('keeps a Peak tester on Peak until the beta grant ends, then Base', () => {
    const rows = [{ ...beta, tier: 'peak', starts_at: '2026-12-19T00:00:00Z' }, thanks]
    expect(currentTier(rows, Date.parse('2027-06-01T00:00:00Z')).tier).toBe('peak')
    expect(currentTier(rows, Date.parse('2027-09-02T00:00:00Z'))).toMatchObject({ tier: 'base', source: 'thanks' })
  })

  it('grants only while the beta is on', () => {
    expect(betaOn(Date.parse('2027-08-31T12:00:00Z'))).toBe(true)
    expect(betaOn(Date.parse('2027-09-01T00:00:00Z'))).toBe(false)
  })

  it('names the year still to come on the account home', () => {
    const rows = [{ ...beta, starts_at: '2026-12-01T00:00:00Z' }, thanks]
    const next = upcomingGrant(rows, NOW)
    expect(next).toEqual({ tier: 'base', name: 'Base', source: 'thanks', startsAt: thanks.starts_at, endsAt: thanks.ends_at })
    expect(upcomingLine(next)).toBe('Then Base: thank-you year for beta testers, until August 31, 2028')
    expect(upcomingGrant(rows, Date.parse('2027-09-02T00:00:00Z'))).toBe(null)
    expect(upcomingGrant([], NOW)).toBe(null)
    expect(upcomingLine(null)).toBe(null)
    expect(SOURCES.thanks).toBe('Thank-you year for beta testers')
  })
})

describe('the gate (CIQ-158)', () => {
  it('gives every feature a lock can name a preview for: a blurb on everything past Free and on Free limits', () => {
    for (const f of FEATURES.filter(f => f.tier !== 'free' || f.limit)) expect(f.blurb, f.key).toMatch(/\.$/)
  })
  it('counts an admin as Peak, like the server', () => {
    expect(ADMIN_TIER.tier).toBe('peak')
    expect(FEATURES.every(f => includes(ADMIN_TIER.tier, f.key))).toBe(true)
  })
  it('points a lock at the tier that has the feature, or that gives more of a Free one', () => {
    expect(unlockTier('weeklyReview').key).toBe('base')
    expect(unlockTier('earlyAccess').key).toBe('peak')
    expect(unlockTier('garage').key).toBe('base')
    expect(unlockTier('coachChat').key).toBe('base')
    expect(unlockTier('overview')).toBeNull()
    expect(unlockTier('nope')).toBeNull()
  })
  it('finds a feature by key, and nothing for an unknown one', () => {
    expect(featureOf('garage').limit.free).toBe(2)
    expect(featureOf('nope')).toBeUndefined()
  })
})

describe('the comparison riders see (CIQ-161)', async () => {
  const { priceLine, compareCell, tierHighlights } = await import('./tiers')
  it('writes prices from PRICES', () => {
    expect(priceLine('free')).toBe('Free')
    expect(priceLine('base')).toBe('$12 a month or $99 a year')
    expect(priceLine('peak')).toBe('$22 a month or $199 a year')
  })
  it('gives each cell a yes / no and the amount for a limit', () => {
    expect(compareCell('free', 'overview')).toEqual({ has: true, text: null, coming: false })
    expect(compareCell('free', 'weeklyReview').has).toBe(false)
    expect(compareCell('free', 'garage').text).toBe('2 bikes')
    expect(compareCell('base', 'garage').text).toBe('No limit')
    expect(compareCell('base', 'coachChat').text).toBe('100 questions a month')
    expect(compareCell('free', 'aiPlans').has).toBe(false)
    expect(compareCell('peak', 'raceStrategy')).toEqual({ has: true, text: null, coming: true })
    expect(compareCell('base', 'raceStrategy').coming).toBe(false)
  })
  it('lists what each tier adds over the one below', () => {
    const base = tierHighlights('base').map(h => h.key)
    expect(base).toEqual(expect.arrayContaining(['weeklyReview', 'coachChat', 'garage', 'analytics', 'aiPlans']))
    expect(base).not.toContain('overview')
    const peak = tierHighlights('peak')
    expect(peak.map(h => h.key)).toEqual(expect.arrayContaining(['coachChat', 'aiPlans', 'raceStrategy', 'earlyAccess']))
    expect(peak.map(h => h.key)).not.toContain('garage') // no limit on Base already
    expect(peak.find(h => h.key === 'raceStrategy').coming).toBe(true)
    expect(tierHighlights('free').length).toBe(FEATURES.filter(f => f.tier === 'free').length)
  })
})
