'use strict'

// Strava webhooks (CIQ-97): a ride the rider deletes in Strava, or access they remove there,
// goes from CadenceIQ within minutes instead of at the next disconnect or nightly run
// (Strava's terms, docs/strava-terms.md).
//
// GET  /api/strava/webhook  Strava's subscription check: echo hub.challenge when the verify
//                           token is ours.
// POST /api/strava/webhook  an event. Strava doesn't sign events, so each one is only a hint:
//                           before deleting anything we ask Strava, as that rider, whether the
//                           activity is really gone or the access really revoked. A forged
//                           event can't delete anyone's data.
//
// Both are public (Strava has no rider session), mounted before the sign-in check. The one
// subscription per Strava app is made by the owner from Settings (admin.cjs → subscribe()).

const crypto  = require('crypto')
const express = require('express')
const fetch   = require('node-fetch')
const strava  = require('./strava.cjs')
const { asRider } = require('./riderState.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { debugLog, upstreamError } = require('./utils.cjs')

const SUBSCRIPTIONS_URL = 'https://www.strava.com/api/v3/push_subscriptions'

// The token Strava echoes back when the subscription is made. Derived from the OAuth state
// secret, so there's no extra secret to keep; locally (no secret) a fixed placeholder.
function verifyToken(secret = process.env.OAUTH_STATE_SECRET) {
  if (!secret) return 'cadenceiq-local'
  return crypto.createHmac('sha256', secret).update('strava-webhook').digest('hex').slice(0, 32)
}

const callbackUrl = frontendOrigin => `${String(frontendOrigin).replace(/\/$/, '')}/api/strava/webhook`

// What one event changes. deps (real ones below, fakes in tests):
//   ridersFor(athleteId) → user ids connected as that Strava athlete
//   status(userId, path) → Strava's HTTP status for that path, as that rider
//   deleteRide(userId, activityId), forget(userId)
// → { done: what happened, per rider } (for tests and debug logs; never sent anywhere).
async function handleEvent(event, deps) {
  const { object_type: type, aspect_type: aspect, object_id: objectId, owner_id: ownerId, updates } = event ?? {}
  const deauthorized = type === 'athlete' && String(updates?.authorized) === 'false'
  const deleted = type === 'activity' && aspect === 'delete'
  if (!(deauthorized || deleted) || ownerId == null || objectId == null) return { done: [] }

  const done = []
  for (const userId of await deps.ridersFor(String(ownerId))) {
    if (deleted) {
      // 404: gone at Strava. 401: our access is gone too, which the athlete event handles.
      if ((await deps.status(userId, `/activities/${Number(objectId)}`)) !== 404) { done.push('kept'); continue }
      await deps.deleteRide(userId, String(objectId))
      done.push('ride deleted')
    } else {
      if ((await deps.status(userId, '/athlete')) !== 401) { done.push('still connected'); continue }
      await deps.forget(userId)
      done.push('forgotten')
    }
  }
  return { done }
}

function realDeps(db) {
  return {
    async ridersFor(athleteId) {
      const { data, error } = await db.from('integration_tokens').select('user_id')
        .eq('provider', 'strava').eq('account_id', athleteId)
      if (error) throw new Error('Could not read integration_tokens')
      return data.map(r => r.user_id)
    },
    status: (userId, path) => asRider(userId, () => strava.stravaStatus(path)),
    async deleteRide(userId, activityId) {
      const { error } = await db.from('activities').delete()
        .eq('user_id', userId).eq('source', 'strava').eq('external_id', activityId)
      if (error) throw new Error('Could not delete the ride')
    },
    forget: userId => strava.forgetStravaRider(db, userId),
  }
}

function webhookRouter({ deps } = {}) {
  const router = express.Router()

  router.get('/', (req, res) => {
    const challenge = req.query['hub.challenge']
    if (req.query['hub.mode'] !== 'subscribe' || req.query['hub.verify_token'] !== verifyToken() || typeof challenge !== 'string') {
      return res.status(403).json({ error: 'Not a subscription check we asked for' })
    }
    res.json({ 'hub.challenge': challenge })
  })

  // Strava wants a 200 within 2 seconds and retries otherwise. The work is a lookup, one call
  // to Strava and a delete, so it's done before answering (a Vercel function stops once it has
  // answered). Failures still answer 200 so Strava doesn't retry forever; the nightly job and
  // Disconnect remain the backstop.
  router.post('/', async (req, res) => {
    try {
      const db = getAdmin()
      if (!db && !deps) return res.json({ ok: true })
      const result = await handleEvent(req.body, deps ?? realDeps(db))
      debugLog('[Strava webhook]', req.body?.object_type, req.body?.aspect_type, result.done.join(', ') || 'ignored')
    } catch (e) {
      console.warn('[Strava webhook] event not applied:', e.message)
    }
    res.json({ ok: true })
  })

  return router
}

// ─── The subscription (one per Strava app), managed by the owner from Settings ─────────────

const appCredentials = () => ({ client_id: process.env.STRAVA_CLIENT_ID, client_secret: process.env.STRAVA_CLIENT_SECRET })

// → { configured, subscribed, callbackUrl, ours }: ours = Strava sends events to this site.
async function subscriptionStatus(frontendOrigin) {
  const creds = appCredentials()
  const url = callbackUrl(frontendOrigin)
  if (!creds.client_id || !creds.client_secret) return { configured: false, subscribed: false, callbackUrl: url, ours: false }
  const res = await fetch(`${SUBSCRIPTIONS_URL}?${new URLSearchParams(creds)}`)
  if (!res.ok) throw upstreamError('Strava subscriptions', res.status, await res.text())
  const subs = await res.json()
  const sub = Array.isArray(subs) ? subs[0] : null
  return { configured: true, subscribed: Boolean(sub), callbackUrl: url, ours: Boolean(sub && sub.callback_url === url) }
}

// Strava calls our GET handler to check the verify token before it answers, so this only
// works from the hosted site (Strava can't reach localhost).
async function subscribe(frontendOrigin) {
  const url = callbackUrl(frontendOrigin)
  if (!/^https:\/\//.test(url) || /localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('Turn this on from the hosted site: Strava can’t reach a local server')
  }
  const creds = appCredentials()
  if (!creds.client_id || !creds.client_secret) throw new Error('STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET not set')
  const res = await fetch(SUBSCRIPTIONS_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    new URLSearchParams({ ...creds, callback_url: url, verify_token: verifyToken() }).toString(),
  })
  if (!res.ok) throw upstreamError('Strava subscription', res.status, await res.text())
  return subscriptionStatus(frontendOrigin)
}

module.exports = { webhookRouter, handleEvent, verifyToken, callbackUrl, subscriptionStatus, subscribe }
