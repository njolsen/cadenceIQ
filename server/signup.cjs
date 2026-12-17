'use strict'

// Sign up from the landing page (CIQ-95). Supabase's own public sign-up stays off, so the server
// makes accounts with the service key, and only while the owner's switch (app_settings, set in
// Settings → Beta testers) is capped (until max_riders riders) or open. Otherwise the landing
// page keeps taking waitlist emails (CIQ-41) and invites (CIQ-28) work as before.
//
// Abuse: every sign-up passes a Cloudflare Turnstile check first (no secret → no sign-up), and
// Supabase limits how many emails it sends. The answer is the same whether or not the email
// already has an account, so the page can't be used to find out who has one: a new rider gets
// Supabase's invite email, an existing one a sign-in link, a removed one nothing.
//
// Never log emails, links or captcha tokens.

const express = require('express')
const { getAdmin } = require('./supabaseAdmin.cjs')
const { grantBeta, allUsers, isRemoved, adminIds, activeRiders, loadSignupSettings } = require('./riders.cjs')

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const SENT = { sent: true }

const fail = (res, status, error, extra) => res.status(status).json({ error, ...extra })

// Cloudflare's answer for a widget token: true only for a token it issued for our secret.
async function captchaPasses(secret, token, fetchImpl) {
  if (!token || typeof token !== 'string' || token.length > 2048) return false
  try {
    const res = await fetchImpl(VERIFY_URL, { method: 'POST', body: new URLSearchParams({ secret, response: token }) })
    const json = await res.json()
    return json.success === true
  } catch {
    return false
  }
}

// Whether the landing page may offer sign-up now: { open, reason } (reason: waitlist | full).
async function signupState(db, captchaSecret) {
  if (!db || !captchaSecret) return { open: false, reason: 'waitlist' }
  const settings = await loadSignupSettings(db)
  if (settings.mode === 'waitlist') return { open: false, reason: 'waitlist' }
  if (settings.mode === 'capped') {
    const [users, admins] = await Promise.all([allUsers(db), adminIds(db)])
    if (activeRiders(users, admins) >= settings.maxRiders) return { open: false, reason: 'full' }
  }
  return { open: true, reason: null }
}

// getDb: the service-key client; captchaSecret: TURNSTILE_SECRET_KEY; fetchImpl for tests.
function signupRouter({ frontendOrigin, getDb = getAdmin, captchaSecret = process.env.TURNSTILE_SECRET_KEY, fetchImpl = fetch }) {
  const router = express.Router()
  const redirectTo = `${frontendOrigin}/athlete`

  router.get('/', async (_req, res) => {
    try {
      res.json(await signupState(getDb(), captchaSecret))
    } catch (err) {
      console.error('Sign-up state failed:', err.message)
      res.json({ open: false, reason: 'waitlist' })
    }
  })

  // { email, agree, captchaToken } → { sent: true }, the same for every email that gets this far.
  router.post('/', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    if (!EMAIL.test(email) || email.length > 254) return fail(res, 400, "That doesn't look like an email address")
    if (req.body?.agree !== true) return fail(res, 400, 'Agree to the terms and privacy policy to create an account')
    const db = getDb()
    try {
      const state = await signupState(db, captchaSecret)
      if (!state.open) return fail(res, 409, state.reason === 'full' ? 'CadenceIQ is full for now. Join the waitlist instead' : "Sign-up isn't open yet. Join the waitlist instead", { waitlist: true })
      if (!(await captchaPasses(captchaSecret, req.body?.captchaToken, fetchImpl))) return fail(res, 400, "We couldn't check that you're not a robot. Try again")

      const existing = (await allUsers(db)).find(u => u.email?.toLowerCase() === email)
      if (existing && isRemoved(existing)) return res.json(SENT)
      const confirmed = existing && (existing.email_confirmed_at || existing.last_sign_in_at)
      const { data, error } = confirmed
        ? await db.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } })
        : await db.auth.admin.inviteUserByEmail(email, { redirectTo })
      if (error) {
        if (error.status === 429) return fail(res, 429, 'Too many sign-ups right now. Try again in an hour, or join the waitlist')
        throw new Error(error.message)
      }
      // A new account in the beta is a tester: Base until the beta ends (CIQ-159). The account
      // stands without it; the owner sees Free in the Testers card and can set it.
      if (!confirmed) await grantBeta(db, data?.user?.id).catch(err => console.error('Beta grant failed:', err.message))
      res.json(SENT)
    } catch (err) {
      console.error('Sign-up failed:', err.message)
      fail(res, 502, "Couldn't create your account just now. Try again in a minute")
    }
  })

  return router
}

module.exports = { signupRouter }
