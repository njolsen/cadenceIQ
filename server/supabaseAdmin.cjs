'use strict'

// Supabase with the service key, for the local server and the sync job only. It bypasses
// row-level security, so it never leaves the server: SUPABASE_SECRET_KEY lives in .env
// (gitignored) or a GitHub Actions secret, never in a VITE_ variable.

const { createClient } = require('@supabase/supabase-js')

let admin
function getAdmin() {
  if (admin !== undefined) return admin
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  admin = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
  return admin
}

// The signed-in user behind a request's "Authorization: Bearer <access token>", or null (also
// for a tester the owner removed, CIQ-28). Results are cached briefly so a burst of requests
// checks the token once.
const verified = new Map() // token → { userId, until }
async function userFromRequest(req) {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '')
  const db = getAdmin()
  if (!m || !db) return null
  const token = m[1]
  const hit = verified.get(token)
  if (hit && hit.until > Date.now()) return hit.userId
  const { data, error } = await db.auth.getUser(token)
  if (error || !data?.user) return null
  if (data.user.banned_until && new Date(data.user.banned_until) > new Date()) return null
  if (verified.size > 100) verified.clear()
  verified.set(token, { userId: data.user.id, until: Date.now() + 5 * 60 * 1000 })
  return data.user.id
}

// Drops a rider's cached sessions, so removing a tester takes effect at once.
function forgetUser(userId) {
  for (const [token, hit] of verified) if (hit.userId === userId) verified.delete(token)
}

module.exports = { getAdmin, userFromRequest, forgetUser }
