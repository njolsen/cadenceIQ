'use strict'

// Accounts and the sign-up switch, shared by the owner's Testers card (admin.cjs, CIQ-28) and
// sign-up from the landing page (signup.cjs, CIQ-95). Everything here needs the service key.

const MODES = ['waitlist', 'capped', 'open']
const DEFAULTS = { mode: 'waitlist', maxRiders: Number(process.env.MAX_TESTERS) || 10 }

// Every account (a beta has a handful).
async function allUsers(db) {
  const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (error) throw new Error(`Couldn't list accounts (${error.message})`)
  return data.users
}

const isRemoved = u => Boolean(u.banned_until && new Date(u.banned_until) > new Date())

async function adminIds(db) {
  const { data, error } = await db.from('app_admins').select('user_id')
  if (error) throw new Error(`Couldn't read admins (${error.message})`)
  return new Set(data.map(r => r.user_id))
}

// Riders who count against the limit: not admins, not removed. except: an id to leave out.
const activeRiders = (users, admins, except) => users.filter(u => !admins.has(u.id) && !isRemoved(u) && u.id !== except).length

// The switch: { mode, maxRiders }. No row yet (migration not applied) → the defaults.
async function loadSignupSettings(db) {
  const { data, error } = await db.from('app_settings').select('signup_mode, max_riders').maybeSingle()
  if (error) throw new Error(`Couldn't read the sign-up setting (${error.message})`)
  return data ? { mode: data.signup_mode, maxRiders: data.max_riders } : { ...DEFAULTS }
}

async function saveSignupSettings(db, { mode, maxRiders }) {
  const { error } = await db.from('app_settings')
    .upsert({ id: true, signup_mode: mode, max_riders: maxRiders, updated_at: new Date().toISOString() })
  if (error) throw new Error(`Couldn't save the sign-up setting (${error.message})`)
}

// Every new tester's grants (CIQ-159, CIQ-197): Base until the beta ends, then the thank-you year
// of Base (betaGrants() in src/lib/tiers.js). Only while the beta is on. Never lowers a grant the
// owner already changed (an existing row is left as it is).
async function grantBeta(db, userId, now = Date.now()) {
  if (!userId) throw new Error('No account to grant')
  const { betaGrants, betaOn } = await import('../src/lib/tiers.js')
  if (!betaOn(now)) return
  const { error } = await db.from('entitlements')
    .upsert(betaGrants(userId), { onConflict: 'user_id,source', ignoreDuplicates: true })
  if (error) throw new Error(`Couldn't save the beta grant (${error.message})`)
}

module.exports = { grantBeta, MODES, allUsers, isRemoved, adminIds, activeRiders, loadSignupSettings, saveSignupSettings }
