'use strict'

// The one gate for every feature, on the server (CIQ-158). What each tier includes lives in
// src/lib/tiers.js (FEATURES, CIQ-156); this reads the rider's grants with the service key and
// answers with it, so the browser's lock is only a courtesy and this is what enforces it.
//
//   riderTier(db, userId) → 'free' | 'base' | 'peak'
//     admins (app_admins) count as Peak: the owner runs and checks everything (View as is the
//     browser's preview of the lower tiers). Without a database (local-only), Peak: one rider,
//     their own machine.
//   requireFeature(key) → middleware: 403 { code: 'tier', feature, needs } when the rider's tier
//     doesn't include it; 503 when the tier can't be read (these routes cost money, so they
//     fail closed).
//   riderHas(db, userId, key) → boolean, for the nightly job.
//   tierOf(req, db) → the tier requireFeature() found (req.tier), else read again: the AI routes
//     pick the tier's model and allowance with it (CIQ-160).
//
// Never logs a rider id.

const { getAdmin } = require('./supabaseAdmin.cjs')

const tiers = () => import('../src/lib/tiers.js')

async function riderTier(db, userId) {
  if (!db) return 'peak'
  if (!userId) return 'free'
  const [grants, admin] = await Promise.all([
    db.from('entitlements').select('tier, source, starts_at, ends_at').eq('user_id', userId),
    db.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle(),
  ])
  if (grants.error || admin.error) throw new Error("Couldn't read the rider's plan")
  if (admin.data) return 'peak'
  const { currentTier } = await tiers()
  return currentTier(grants.data ?? []).tier
}

async function riderHas(db, userId, key) {
  const { includes } = await tiers()
  return includes(await riderTier(db, userId), key)
}

function requireFeature(key, { getDb = getAdmin } = {}) {
  return async (req, res, next) => {
    let tier
    try {
      tier = await riderTier(getDb(), req.userId)
    } catch (err) {
      console.error('Plan check failed:', err.message)
      return res.status(503).json({ error: "Couldn't check your plan. Try again in a minute" })
    }
    const { includes, tierFor, FEATURES } = await tiers()
    req.tier = tier
    if (includes(tier, key)) return next()
    const needs = tierFor(key)
    const name = FEATURES.find(f => f.key === key)?.name ?? 'This'
    res.status(403).json({ error: `${name}: part of ${needs?.name ?? 'a paid plan'}`, code: 'tier', feature: key, needs: needs?.key ?? null })
  }
}

async function tierOf(req, db) {
  return req.tier ?? riderTier(db, req.userId)
}

module.exports = { riderTier, riderHas, requireFeature, tierOf }
