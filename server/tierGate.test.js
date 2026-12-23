import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { riderTier, riderHas, requireFeature } = require('./tierGate.cjs')

// A service-key client holding entitlements and app_admins rows.
function fakeDb({ grants = [], admins = [], fail = false } = {}) {
  return {
    from: name => {
      const filters = []
      const rows = () => (name === 'entitlements' ? grants : admins).filter(r => filters.every(f => f(r)))
      const b = {
        select: () => b,
        eq: (k, v) => { filters.push(r => r[k] === v); return b },
        maybeSingle: () => Promise.resolve(fail ? { data: null, error: { message: 'down' } } : { data: rows()[0] ?? null, error: null }),
        then: (ok, bad) => Promise.resolve(fail ? { data: null, error: { message: 'down' } } : { data: rows(), error: null }).then(ok, bad),
      }
      return b
    },
  }
}
const grant = (user_id, tier, ends_at = null) => ({ user_id, tier, source: 'beta', starts_at: '2026-01-01T00:00:00Z', ends_at })

async function call(mw, userId) {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this }, json(b) { this.body = b; return this } }
  let passed = false
  await mw({ userId }, res, () => { passed = true })
  return { passed, status: res.statusCode, body: res.body }
}

describe('the server gate (CIQ-158)', () => {
  it('reads the tier from the rider\'s grants; admins are Peak; local-only has everything', async () => {
    expect(await riderTier(fakeDb({ grants: [grant('u1', 'base')] }), 'u1')).toBe('base')
    expect(await riderTier(fakeDb({ grants: [grant('u1', 'peak', '2026-02-01T00:00:00Z')] }), 'u1')).toBe('free')
    expect(await riderTier(fakeDb({ grants: [grant('u2', 'peak')] }), 'u1')).toBe('free')
    expect(await riderTier(fakeDb({ admins: [{ user_id: 'u1' }] }), 'u1')).toBe('peak')
    expect(await riderTier(null, 'u1')).toBe('peak')
    expect(await riderTier(fakeDb(), null)).toBe('free')
    await expect(riderTier(fakeDb({ fail: true }), 'u1')).rejects.toThrow("Couldn't read")
  })

  it('lets a rider through only to what their tier includes', async () => {
    const db = fakeDb({ grants: [grant('base', 'base')] })
    const opts = { getDb: () => db }
    expect(await call(requireFeature('weeklyReview', opts), 'base')).toMatchObject({ passed: true })
    expect(await call(requireFeature('coachChat', opts), 'free')).toMatchObject({ passed: true }) // 3 a month on Free (CIQ-160 counts them)
    const locked = await call(requireFeature('aiPlans', opts), 'free')
    expect(locked).toMatchObject({ passed: false, status: 403, body: { code: 'tier', feature: 'aiPlans', needs: 'base' } })
    expect(locked.body.error).toContain('part of Base')
    expect(await riderHas(db, 'base', 'upgradeTest')).toBe(true)
    expect(await riderHas(db, 'free', 'upgradeTest')).toBe(false)
    // The AI's wording of the day left the plans (CIQ-258): refused even on Peak.
    expect(await riderHas(db, 'peak', 'aiStory')).toBe(false)
  })

  it('fails closed when the plan can\'t be read', async () => {
    const r = await call(requireFeature('weeklyReview', { getDb: () => fakeDb({ fail: true }) }), 'u1')
    expect(r).toMatchObject({ passed: false, status: 503 })
  })
})
