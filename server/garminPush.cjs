'use strict'

// Garmin pushes (CIQ-39): Garmin POSTs JSON to us when a connected rider records an
// activity, removes CadenceIQ, or changes what they share.
//
// POST /api/garmin/push/<key>/activities        { activities: [summary, …] }
// POST /api/garmin/push/<key>/activity-details  { activityDetails: [{ activityId, summary, samples }, …] }
// POST /api/garmin/push/<key>/deregistrations   { deregistrations: [{ userId }] }
// POST /api/garmin/push/<key>/permissions       { userPermissionsChange: [{ userId, permissions }] }
// POST /api/garmin/push/<key>/dailies | sleeps | hrv   { dailies | sleeps | hrv: [summary, …] }
//   a Garmin watch's health days (CIQ-177, garminHealth.cjs) → recovery_days source 'garmin'
//
// Pushes aren't signed. <key> is a secret derived from OAUTH_STATE_SECRET and only given to
// Garmin (the owner copies the URLs from Settings → Beta testers), so others can't post rides.
// The two that remove or change access are also checked with Garmin, as that rider, before
// anything changes: a forged deregistration can't delete anyone's data.
//
// Public (Garmin has no rider session), mounted before the sign-in check, with a bigger body
// limit than the app's (activity details carry samples).

const crypto  = require('crypto')
const express = require('express')
const garmin  = require('./garmin.cjs')
const health  = require('./garminHealth.cjs')
const { asRider } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { debugLog } = require('./utils.cjs')

const KINDS = {
  'activities':       'activities',
  'activity-details': 'activityDetails',
  'deregistrations':  'deregistrations',
  'permissions':      'userPermissionsChange',
  ...health.KIND_FIELDS, // dailies, sleeps, hrv (CIQ-177)
}
const HEALTH_KINDS = Object.keys(health.KIND_FIELDS)

function pushKey(secret = process.env.OAUTH_STATE_SECRET) {
  if (!secret) return 'local'
  return crypto.createHmac('sha256', secret).update('garmin-push').digest('hex').slice(0, 32)
}

const sameText = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

// The URLs to enter in Garmin's endpoint configuration.
const pushUrls = frontendOrigin => Object.fromEntries(Object.keys(KINDS).map(kind =>
  [kind, `${String(frontendOrigin).replace(/\/$/, '')}/api/garmin/push/${pushKey()}/${kind}`]))

// What one push changes. deps (real ones below, fakes in tests):
//   riderFor(garminUserId) → CadenceIQ user id or null
//   canExport(userId) → the rider shares activities with us (their saved permissions)
//   saveActivities(userId, items) → how many were saved
//   canExportHealth(userId), saveHealth(userId, kind, items) → the same for health days (CIQ-177)
//   status(userId) → Garmin's HTTP status for the rider's registration (401: gone)
//   forget(userId), refreshPermissions(userId)
// → { done: what happened per item } (tests and debug logs only).
async function handlePush(kind, body, deps) {
  const field = KINDS[kind]
  const items = Array.isArray(body?.[field]) ? body[field] : []
  const done = []
  const byRider = new Map()
  for (const item of items) {
    const garminUser = item?.userId != null ? String(item.userId) : null
    const userId = garminUser && await deps.riderFor(garminUser)
    if (!userId) { done.push('unknown rider'); continue }
    if (kind === 'deregistrations') {
      const status = await deps.status(userId)
      if (status !== 401 && status !== 403) { done.push('still connected'); continue }
      await deps.forget(userId)
      done.push('forgotten')
    } else if (kind === 'permissions') {
      await deps.refreshPermissions(userId)
      done.push('permissions updated')
    } else {
      if (!byRider.has(userId)) byRider.set(userId, [])
      byRider.get(userId).push(item)
    }
  }
  const isHealth = HEALTH_KINDS.includes(kind)
  for (const [userId, list] of byRider) {
    if (!(await (isHealth ? deps.canExportHealth(userId) : deps.canExport(userId)))) { done.push('not shared'); continue }
    done.push(`saved ${await (isHealth ? deps.saveHealth(userId, kind, list) : deps.saveActivities(userId, list))}`)
  }
  return { done }
}

function realDeps(db) {
  async function tokenRow(userId) {
    const { data, error } = await db.from('integration_tokens').select('profile')
      .eq('provider', 'garmin').eq('user_id', userId).maybeSingle()
    if (error) throw new Error('Could not read integration_tokens')
    return data
  }
  return {
    async riderFor(garminUser) {
      const { data, error } = await db.from('integration_tokens').select('user_id')
        .eq('provider', 'garmin').eq('account_id', garminUser).limit(1)
      if (error) throw new Error('Could not read integration_tokens')
      return data[0]?.user_id ?? null
    },
    async canExport(userId) {
      return garmin.canExportActivities(await tokenRow(userId))
    },
    async canExportHealth(userId) {
      return health.canExportHealth(await tokenRow(userId))
    },
    saveHealth: (userId, kind, items) => health.saveHealthDays(db, userId, kind, items),
    async saveActivities(userId, items) {
      const { data: profile } = await db.from('profiles').select('ftp, threshold_hr').eq('id', userId).maybeSingle()
      const activities = await garmin.activitiesFromPush(items, { ftp: profile?.ftp ?? null, thresholdHr: profile?.threshold_hr ?? null })
      if (!activities.length) return 0
      const { activityRow, upsertBatches } = await import('../src/lib/activityRows.js')
      const rows = activities.map(a => activityRow(userId, a))
      // A summary push has no samples, so no best efforts (CIQ-146) or route (CIQ-247): those
      // rows leave the columns out and are saved apart, so they never blank what a details push kept.
      for (const batch of upsertBatches(rows)) {
        const { error } = await db.from('activities').upsert(batch, { onConflict: 'user_id,source,external_id' })
        if (error) throw new Error('Could not save the Garmin activities')
      }
      return rows.length
    },
    status: userId => asRider(userId, () => garmin.registrationStatus()),
    forget: userId => garmin.forgetGarminRider(db, userId),
    refreshPermissions: userId => asRider(userId, () => garmin.refreshPermissions()),
  }
}

function pushRouter({ deps } = {}) {
  const router = express.Router()
  router.post('/:key/:kind', express.json({ limit: '4mb' }), async (req, res) => {
    const { key, kind } = req.params
    if (!sameText(key, pushKey()) || !KINDS[kind]) return res.status(404).json({ error: 'Not found' })
    try {
      const db = getAdmin()
      if (!db && !deps) return res.json({ ok: true })
      const result = await handlePush(kind, req.body, deps ?? realDeps(db))
      debugLog('[Garmin push]', kind, result.done.join(', ') || 'nothing')
      res.json({ ok: true })
    } catch (e) {
      // A failure answers 500 so Garmin sends the push again later.
      console.warn('[Garmin push] not applied:', e.message)
      res.status(500).json({ error: 'Not applied' })
    }
  })
  return router
}

module.exports = { pushRouter, handlePush, pushKey, pushUrls, KINDS, realDeps }
