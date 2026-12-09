'use strict'

// One-time `state` values for OAuth round trips (Whoop, Strava): a callback we didn't
// start is refused, and the state remembers which signed-in user started it.

const crypto = require('crypto')

const TTL_MS = 10 * 60 * 1000
const pending = new Map() // state → { provider, userId, expires }

function createState(provider, userId) {
  const now = Date.now()
  for (const [s, v] of pending) if (v.expires < now) pending.delete(s)
  const state = crypto.randomBytes(16).toString('hex')
  pending.set(state, { provider, userId: userId ?? null, expires: now + TTL_MS })
  return state
}

// → { userId } once for a valid state of this provider, else null.
function takeState(provider, state) {
  const v = pending.get(state)
  pending.delete(state)
  if (!v || v.provider !== provider || v.expires < Date.now()) return null
  return { userId: v.userId }
}

module.exports = { createState, takeState }
