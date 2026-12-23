'use strict'

// Rate limits on the API (CIQ-135). Vercel runs many short-lived copies of the server, so the
// counts live in the database (public.rate_hit(), a fixed window per bucket), not in memory.
// A bucket is a rule plus a keyed hash of the rider id or the IP address, so no raw address is
// ever stored. If the count can't be read (database down, local mode without the service key)
// the request goes through: a limit must never take the app down with it.
//
// Every number is here. A rule counts each matching request once, per rider or per address.

const crypto = require('crypto')
const { getAdmin } = require('./supabaseAdmin.cjs')

const MIN = 60
const RULES = {
  // Every /api and /auth request, by address (several riders can share one, so it's generous).
  ip:      { by: 'ip',    limit: 600, window: MIN },
  // Every /api request from a signed-in rider.
  rider:   { by: 'rider', limit: 300, window: MIN },
  // Creating an account (public, also behind Turnstile).
  signup:  { by: 'ip',    limit: 5,   window: 15 * MIN },
  // The Apple Watch Shortcut (public, the rider's key is the proof).
  apple:   { by: 'ip',    limit: 30,  window: 10 * MIN },
  // The parts email's unsubscribe link (public, the link's token is the proof).
  unsubscribe: { by: 'ip', limit: 20, window: 10 * MIN },
  // Ride files: one request per ride, so a history import sends many; it waits and goes on.
  upload:  { by: 'rider', limit: 600, window: 5 * MIN },
  // The AI coach and plan AI, on top of the coach's own daily and monthly caps.
  ai:      { by: 'rider', limit: 20,  window: 10 * MIN },
  // Connect buttons and manual syncs, which call the providers.
  connect: { by: 'rider', limit: 30,  window: 10 * MIN },
  // Kudos, comments and hiding rides in the feed.
  social:  { by: 'rider', limit: 60,  window: 5 * MIN },
  // BikeReg's public search, which we proxy.
  bikereg: { by: 'rider', limit: 30,  window: MIN },
}

// The visitor's address. On Vercel x-real-ip / x-forwarded-for are set by Vercel's edge (a
// client's own value is overwritten); locally it's the socket's.
function clientIp(req) {
  const real = req.get?.('x-real-ip')
  if (real) return real.trim()
  const fwd = req.get?.('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return req.socket?.remoteAddress || 'unknown'
}

// A secret for the hashes, from the server's own secret (never stored); a random one per copy
// when there is none (local), which only means counts don't carry between restarts.
let hashKey
function keyFor(env = process.env) {
  if (hashKey) return hashKey
  const base = env.OAUTH_STATE_SECRET || env.TOKEN_ENCRYPTION_KEY
  hashKey = base ? crypto.createHmac('sha256', base).update('ciq-rate-limit').digest() : crypto.randomBytes(32)
  return hashKey
}

const bucketFor = (name, who, key = keyFor()) =>
  `${name}:${crypto.createHmac('sha256', key).update(String(who)).digest('base64url').slice(0, 32)}`

function tooMany(res, retryAfter) {
  const secs = Math.max(1, Math.ceil(retryAfter || 60))
  res.set('Retry-After', String(secs))
  const wait = secs < 90 ? `${secs} seconds` : `${Math.ceil(secs / 60)} minutes`
  return res.status(429).json({ error: `Too many requests. Try again in ${wait}`, code: 'rate_limited', retryAfter: secs })
}

// Express middleware for one rule. getDb: the service-key client (tests pass a fake).
function rateLimit(name, { getDb = getAdmin, rules = RULES } = {}) {
  const rule = rules[name]
  if (!rule) throw new Error(`Unknown rate rule ${name}`)
  return async (req, res, next) => {
    const who = rule.by === 'rider' ? req.userId : clientIp(req)
    const db = getDb()
    if (!who || !db) return next()
    try {
      const { data, error } = await db.rpc('rate_hit', { p_bucket: bucketFor(name, who), p_window_seconds: rule.window })
      if (error) throw new Error(error.message)
      const row = Array.isArray(data) ? data[0] : data
      if (row && row.hits > rule.limit) {
        console.warn(`Rate limit ${name} reached`) // never the rider id or address
        return tooMany(res, row.retry_after)
      }
    } catch (err) {
      console.error(`Rate limit ${name} not checked:`, err.message)
    }
    next()
  }
}

module.exports = { RULES, rateLimit, clientIp, bucketFor }
