'use strict'

// The `state` of an OAuth round trip (Whoop, Strava). It carries which signed-in rider
// started the login, signed so it can't be forged, and expires after 10 minutes. Nothing
// is kept in memory, so the callback can land on another server instance (CIQ-17).
//
// The state alone could be replayed in someone else's browser, so createState also returns
// a nonce that the server sets as a cookie at /connect; the callback only accepts the state
// in the browser holding that cookie (see server.cjs).

const crypto = require('crypto')

const TTL_MS = 10 * 60 * 1000

let processSecret
function secret() {
  const s = process.env.OAUTH_STATE_SECRET
  if (s) {
    if (s.length < 32) throw new Error('OAUTH_STATE_SECRET must be at least 32 characters')
    return s
  }
  if (process.env.VERCEL || process.env.HOSTED) throw new Error('OAUTH_STATE_SECRET is not set on the server')
  return (processSecret ??= crypto.randomBytes(32).toString('hex')) // local: logins don't outlive the process
}

const sign = body => crypto.createHmac('sha256', secret()).update(body).digest('base64url')

// → { state, nonce }
function createState(provider, userId) {
  const nonce = crypto.randomBytes(16).toString('base64url')
  const body = Buffer.from(JSON.stringify({ p: provider, u: userId ?? null, e: Date.now() + TTL_MS, n: nonce })).toString('base64url')
  return { state: `${body}.${sign(body)}`, nonce }
}

const sameText = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

// → { userId } for a state this server signed for this provider, not expired, whose nonce
// matches the browser's cookie; else null.
function takeState(provider, state, nonce) {
  if (typeof state !== 'string' || !nonce) return null
  const [body, sig, extra] = state.split('.')
  if (!body || !sig || extra !== undefined || !sameText(sig, sign(body))) return null
  let v
  try { v = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) } catch { return null }
  if (v.p !== provider || !(v.e > Date.now()) || !sameText(v.n, nonce)) return null
  return { userId: v.u, nonce: v.n }
}

// The PKCE code verifier for a login (Garmin, CIQ-39), derived from its nonce: the browser
// holds the nonce in an HttpOnly cookie and only the server can turn it into the verifier,
// so nothing is stored between /connect and the callback. 43 characters, as PKCE requires.
function pkceVerifier(nonce) {
  if (!nonce) throw new Error('No login to finish')
  return crypto.createHmac('sha256', secret()).update(`pkce:${nonce}`).digest('base64url')
}

module.exports = { createState, takeState, pkceVerifier }
