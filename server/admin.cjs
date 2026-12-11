'use strict'

// Invite-only testers (CIQ-28). The owner (a row in app_admins) invites riders by email or by
// a link they send themselves, sees who has joined, and removes or restores a tester. Needs
// the service key (Supabase's auth admin API). Public sign-up stays off: an invite is the only
// way in. Removing a tester blocks sign-in (a ban, so it can be undone), signs out their
// sessions within the hour, and drops their Whoop / Strava / Google tokens so the nightly job
// stops syncing them; their data is kept.
//
// Never log emails, invite links or tokens: invite links sign the tester in.

const express = require('express')
const { getAdmin, forgetUser } = require('./supabaseAdmin.cjs')

const MAX_TESTERS = Number(process.env.MAX_TESTERS) || 10
const FOREVER = '876000h' // Supabase bans for a duration: 100 years
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const fail = (res, status, error) => res.status(status).json({ error })

async function isAdmin(db, userId) {
  const { data, error } = await db.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`Couldn't check admin rights (${error.message})`)
  return Boolean(data)
}

// Every account (a beta has a handful), with its admin flag.
async function allUsers(db) {
  const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (error) throw new Error(`Couldn't list accounts (${error.message})`)
  return data.users
}

const isRemoved = u => Boolean(u.banned_until && new Date(u.banned_until) > new Date())

// auth user + profile → what the Testers card shows.
function tester(u, profile, admins) {
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ')
  return {
    id: u.id,
    email: u.email,
    name: name || null,
    admin: admins.has(u.id),
    invitedAt: u.invited_at ?? null,
    joinedAt: u.email_confirmed_at ?? u.confirmed_at ?? null,
    lastSignInAt: u.last_sign_in_at ?? null,
    removed: isRemoved(u),
  }
}

// getDb: the service-key client (tests pass a fake).
function adminRouter({ frontendOrigin, getDb = getAdmin }) {
  const router = express.Router()

  // Only an admin, signed in, with the service key on the server.
  router.use(async (req, res, next) => {
    const db = getDb()
    if (!db) return fail(res, 503, "Inviting testers needs the server's Supabase service key (SUPABASE_SECRET_KEY)")
    if (!req.userId) return fail(res, 401, 'Sign in to CadenceIQ first')
    try {
      if (!(await isAdmin(db, req.userId))) return fail(res, 403, 'Only the owner can manage testers')
    } catch (err) {
      return fail(res, 503, err.message)
    }
    req.db = db
    next()
  })

  router.get('/testers', async (req, res) => {
    try {
      const users = await allUsers(req.db)
      const [{ data: profiles, error }, { data: adminRows, error: adminError }] = await Promise.all([
        req.db.from('profiles').select('id, first_name, last_name').in('id', users.map(u => u.id)),
        req.db.from('app_admins').select('user_id'),
      ])
      if (error || adminError) throw new Error((error ?? adminError).message)
      const admins = new Set(adminRows.map(r => r.user_id))
      const byId = new Map(profiles.map(p => [p.id, p]))
      const list = users.map(u => tester(u, byId.get(u.id), admins))
        .sort((a, b) => Number(b.admin) - Number(a.admin) || (a.invitedAt ?? a.joinedAt ?? '').localeCompare(b.invitedAt ?? b.joinedAt ?? ''))
      res.json({ testers: list, max: MAX_TESTERS })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  // { email, send: true } emails Supabase's invite; send: false returns the link to send yourself.
  router.post('/invite', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    if (!EMAIL.test(email)) return fail(res, 400, 'Enter an email address')
    try {
      const users = await allUsers(req.db)
      const { data: adminRows } = await req.db.from('app_admins').select('user_id')
      const admins = new Set((adminRows ?? []).map(r => r.user_id))
      const existing = users.find(u => u.email?.toLowerCase() === email)
      if (existing && isRemoved(existing)) return fail(res, 409, 'That rider was removed: restore them instead')
      if (existing && (existing.email_confirmed_at || existing.last_sign_in_at)) return fail(res, 409, 'That rider already has an account')
      const active = users.filter(u => !admins.has(u.id) && !isRemoved(u) && u.id !== existing?.id).length
      if (active >= MAX_TESTERS) return fail(res, 409, `The beta is full (${MAX_TESTERS} testers). Remove one first`)

      const redirectTo = `${frontendOrigin}/athlete`
      if (req.body?.send) {
        const { error } = await req.db.auth.admin.inviteUserByEmail(email, { redirectTo })
        if (error) {
          if (error.status === 429) return fail(res, 429, "Supabase's free email limit was hit (a few emails an hour). Copy the invite link instead and send it yourself")
          throw new Error(error.message)
        }
        return res.json({ sent: true })
      }
      const { data, error } = await req.db.auth.admin.generateLink({ type: 'invite', email, options: { redirectTo } })
      if (error) throw new Error(error.message)
      res.json({ link: data.properties.action_link })
    } catch (err) {
      console.error('Supabase invite failed:', err.message)
      fail(res, 502, `Couldn't invite: ${err.message}`)
    }
  })

  // Remove / restore a tester. Admins (the owner) can't be removed here.
  async function setRemoved(req, res, removed) {
    const id = req.params.id
    try {
      if (id === req.userId || (await isAdmin(req.db, id))) return fail(res, 400, "The owner can't be removed")
      const { error } = await req.db.auth.admin.updateUserById(id, { ban_duration: removed ? FOREVER : 'none' })
      if (error) throw new Error(error.message)
      forgetUser(id)
      if (removed) {
        const { error: tokenError } = await req.db.from('integration_tokens').delete().eq('user_id', id)
        if (tokenError) throw new Error(`Removed, but couldn't drop their app connections (${tokenError.message})`)
      }
      res.json({ ok: true })
    } catch (err) {
      fail(res, 502, err.message)
    }
  }
  router.post('/testers/:id/remove', (req, res) => setRemoved(req, res, true))
  router.post('/testers/:id/restore', (req, res) => setRemoved(req, res, false))

  return router
}

module.exports = { adminRouter }
