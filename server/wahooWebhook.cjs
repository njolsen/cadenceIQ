'use strict'

// Wahoo's webhook (CIQ-149): Wahoo POSTs JSON here as each workout summary is uploaded or changed
// (event_type 'workout_summary', with the Wahoo user's id and the summary).
//
// POST /api/wahoo/webhook   { event_type, webhook_token, user: { id }, workout_summary: { id, workout: { id } } }
//
// Every call carries the webhook_token the owner set in Wahoo's developer portal (WAHOO_WEBHOOK_TOKEN,
// a server secret); anything without it is ignored, as Wahoo's docs say. Even then the payload's
// numbers aren't trusted: the workout is read back from Wahoo as that rider (wahoo.getWahooRide),
// so only Wahoo's own answer, and its file address, are used.
//
// Public (Wahoo has no rider session), mounted before the sign-in check. Wahoo retries anything
// but a 200 (after 30 min, 4 h, 24 h, 72 h), so only a failure on our side answers 500; an
// unknown rider or a workout that isn't a ride is a 200. Duplicates are fine: rows are upserts.

const crypto  = require('crypto')
const express = require('express')
const wahoo   = require('./wahoo.cjs')
const { asRider } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { debugLog } = require('./utils.cjs')

const sameText = (a, b) => {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''))
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y)
}

// What one call changes. deps (real ones below, fakes in tests):
//   riderFor(wahooUserId) → CadenceIQ user id or null
//   fetchRide(userId, workoutId) → the ride read from Wahoo as that rider, or null
//   save(userId, rides) → how many were saved
// → { status, done } (done for tests and debug logs only).
async function handleEvent(body, { token, deps }) {
  if (!token || !sameText(body?.webhook_token, token)) return { status: 401, done: 'bad token' }
  if (body?.event_type !== 'workout_summary') return { status: 200, done: 'ignored' }
  const wahooUser = body?.user?.id != null ? String(body.user.id) : null
  const workoutId = body?.workout_summary?.workout?.id ?? body?.workout_summary?.workout_id
  if (!wahooUser || workoutId == null) return { status: 200, done: 'incomplete' }
  const userId = await deps.riderFor(wahooUser)
  if (!userId) return { status: 200, done: 'unknown rider' }
  const ride = await deps.fetchRide(userId, String(workoutId))
  if (!ride) return { status: 200, done: 'not a ride' }
  return { status: 200, done: `saved ${await deps.save(userId, [ride])}` }
}

function realDeps(db) {
  return {
    async riderFor(wahooUser) {
      const { data, error } = await db.from('integration_tokens').select('user_id')
        .eq('provider', 'wahoo').eq('account_id', wahooUser).limit(1)
      if (error) throw new Error('Could not read integration_tokens')
      return data[0]?.user_id ?? null
    },
    async fetchRide(userId, workoutId) {
      const scoring = await wahoo.scoringFor(db, userId)
      return asRider(userId, () => wahoo.getWahooRide(workoutId, scoring))
    },
    save: (userId, rides) => wahoo.saveRides(db, userId, rides),
  }
}

function webhookRouter({ deps, token } = {}) {
  const router = express.Router()
  router.post('/', express.json({ limit: '256kb' }), async (req, res) => {
    const secret = token ?? process.env.WAHOO_WEBHOOK_TOKEN
    if (!secret) return res.status(404).json({ error: 'Not found' })
    try {
      const db = deps ? null : getAdmin()
      if (!deps && !db) return res.json({ ok: true })
      const result = await handleEvent(req.body, { token: secret, deps: deps ?? realDeps(db) })
      debugLog('[Wahoo webhook]', result.done)
      res.status(result.status).json(result.status === 200 ? { ok: true } : { error: 'Not accepted' })
    } catch (e) {
      // Our failure: 500, so Wahoo sends it again later.
      console.warn('[Wahoo webhook] not applied:', e.message)
      res.status(500).json({ error: 'Not applied' })
    }
  })
  return router
}

module.exports = { webhookRouter, handleEvent, realDeps }
