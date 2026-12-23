'use strict'

// One-click unsubscribe from the weekly parts email (CIQ-254), without signing in.
//
// Each email carries a link token: AES-256-GCM over { rider id, when it was made }, with a key
// derived (HKDF) from TOKEN_ENCRYPTION_KEY, so the nightly job (which makes them) and the server
// (which reads them) share it, and the token shows no id in clear. A token works for 60 days, and
// only while the rider hasn't changed the setting since it was made (profiles.parts_digest_changed_at),
// so it works once, and an old email can't turn the email off again after the rider turns it back on.
//
//   POST /api/email/unsubscribe  { t } (the /unsubscribe page) or ?t=… with the body
//        List-Unsubscribe=One-Click (RFC 8058: Gmail's and Apple Mail's own button)
//        → 200 { off: true } when this link turned it off, else 200 { off: false }: an unknown,
//          expired and used link all answer the same.
//   GET  /api/email/unsubscribe?t=…  → the /unsubscribe page (a GET never changes anything: mail
//        scanners open links).
//
// Public, so it's rate limited by address (rateLimit('unsubscribe')). Never log a token.

const crypto = require('crypto')
const express = require('express')
const { tokenKey } = require('./tokenCrypto.cjs')
const { getAdmin } = require('./supabaseAdmin.cjs')

const TTL_MS = 60 * 86400000
const SKEW_MS = 5 * 60000
const MAX_LEN = 300
const AAD = Buffer.from('ciq-unsubscribe')

let localKey
// The token key, or null when hosted without TOKEN_ENCRYPTION_KEY (then emails carry no link).
function unsubKey(env = process.env) {
  const base = tokenKey(env)
  if (!base) return env.VERCEL || env.HOSTED ? null : (localKey ??= crypto.randomBytes(32))
  return Buffer.from(crypto.hkdfSync('sha256', base, Buffer.alloc(0), 'ciq-unsubscribe-v1', 32))
}

// → a token for this rider, or null without a key.
function makeUnsubToken(userId, now = Date.now(), env = process.env) {
  const key = unsubKey(env)
  if (!key || !userId) return null
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(AAD)
  const data = Buffer.concat([cipher.update(JSON.stringify({ u: userId, i: now }), 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map(b => b.toString('base64url')).join('.')
}

// → { userId, issuedAt } for a token this server made, not expired; else null.
function readUnsubToken(token, now = Date.now(), env = process.env) {
  if (typeof token !== 'string' || token.length > MAX_LEN || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null
  const key = unsubKey(env)
  if (!key) return null
  const [iv, tag, data] = token.split('.').map(s => Buffer.from(s, 'base64url'))
  if (iv.length !== 12 || tag.length !== 16) return null
  let v
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAAD(AAD)
    decipher.setAuthTag(tag)
    v = JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'))
  } catch {
    return null
  }
  if (typeof v?.u !== 'string' || !Number.isFinite(v?.i)) return null
  if (v.i > now + SKEW_MS || now - v.i > TTL_MS) return null
  return { userId: v.u, issuedAt: v.i }
}

// → 'off' when this token turned the email off, else 'invalid'. Throws when the database can't be read.
async function unsubscribe({ db, token, now = Date.now(), env = process.env }) {
  const t = readUnsubToken(token, now, env)
  if (!t) return 'invalid'
  const { data: p, error } = await db.from('profiles').select('id, parts_digest, parts_digest_changed_at').eq('id', t.userId).maybeSingle()
  if (error) throw new Error('Could not read the setting')
  if (!p?.parts_digest) return 'invalid'
  const changed = p.parts_digest_changed_at ? Date.parse(p.parts_digest_changed_at) : null
  if (changed && changed > t.issuedAt) return 'invalid'
  const { data: done, error: saveError } = await db.from('profiles').update({ parts_digest: false })
    .eq('id', t.userId).eq('parts_digest', true).select('id')
  if (saveError) throw new Error('Could not save the setting')
  return done?.length ? 'off' : 'invalid'
}

function unsubscribeRouter({ getDb = getAdmin, env = process.env } = {}) {
  const router = express.Router()
  router.get('/', (req, res) => {
    const t = typeof req.query.t === 'string' && req.query.t.length <= MAX_LEN ? req.query.t : ''
    res.set('Cache-Control', 'no-store').redirect(303, `/unsubscribe${t ? `#${encodeURIComponent(t)}` : ''}`)
  })
  router.post('/', express.urlencoded({ extended: false, limit: '2kb' }), async (req, res) => {
    res.set('Cache-Control', 'no-store')
    const token = req.body?.t ?? req.query.t
    const db = getDb()
    if (!db) return res.status(503).json({ error: 'Unsubscribe isn’t available here' })
    try {
      res.json({ off: (await unsubscribe({ db, token, env })) === 'off' })
    } catch (err) {
      console.error('Unsubscribe failed:', err.message) // never the token
      res.status(503).json({ error: 'Couldn’t turn the email off. Try again' })
    }
  })
  return router
}

module.exports = { makeUnsubToken, readUnsubToken, unsubscribe, unsubscribeRouter, unsubKey, TTL_MS }
