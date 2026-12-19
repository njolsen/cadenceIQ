import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const express = require('express')
const { signupRouter } = require('./signup.cjs')

const FUTURE = '2126-01-01T00:00:00Z'

// A fake service-key client: accounts, app_admins, app_settings, and the two emails it can send.
function fakeDb(users, settings) {
  const calls = []
  const from = name => {
    const builder = {
      select: () => builder,
      upsert: (rows, opts) => { calls.push([].concat(rows).map(row => `grant ${row.user_id} ${row.tier} ${row.source}${opts.ignoreDuplicates ? ' keep' : ''}`).join(' + ')); return Promise.resolve({ error: null }) },
      maybeSingle: () => Promise.resolve({ data: name === 'app_settings' ? settings : null, error: null }),
      then: (ok, bad) => Promise.resolve({ data: name === 'app_admins' ? [{ user_id: 'owner' }] : [], error: null }).then(ok, bad),
    }
    return builder
  }
  return {
    calls,
    from,
    auth: {
      signInWithOtp: async ({ email, options }) => { calls.push(`link ${email} ${options.shouldCreateUser} ${options.emailRedirectTo}`); return { error: null } },
      admin: {
        listUsers: async () => ({ data: { users }, error: null }),
        inviteUserByEmail: async (email, opts) => { calls.push(`invite ${email} ${opts.redirectTo}`); return { data: { user: { id: `id-${email}` } }, error: null } },
      },
    },
  }
}

let server, base, db, users, settings, secret, captchaOk, verified
async function start() {
  const app = express()
  app.use(express.json())
  const fetchImpl = async (url, { body }) => { verified.push([url, body.get('secret'), body.get('response')]); return { json: async () => ({ success: captchaOk }) } }
  app.use('/api/signup', signupRouter({ frontendOrigin: 'https://app.test', getDb: () => db, captchaSecret: secret, fetchImpl }))
  await new Promise(r => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/signup`
}
const post = body => fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const ok = { agree: true, captchaToken: 'tok' }

beforeEach(async () => {
  users = [
    { id: 'owner', email: 'owner@example.com', email_confirmed_at: '2026-12-01T00:00:00Z' },
    { id: 'r1', email: 'member@example.com', email_confirmed_at: '2026-12-02T00:00:00Z' },
    { id: 'r2', email: 'invited@example.com', invited_at: '2026-12-03T00:00:00Z' },
    { id: 'r3', email: 'removed@example.com', email_confirmed_at: '2026-12-02T00:00:00Z', banned_until: FUTURE },
  ]
  settings = { signup_mode: 'open', max_riders: 10 }
  secret = 'turnstile-secret'
  captchaOk = true
  verified = []
  db = fakeDb(users, settings)
  await start()
})
afterEach(() => new Promise(r => server.close(r)))

describe('sign up from the landing page (CIQ-95)', () => {
  it('says whether sign-up is open: the switch, the limit, and the captcha secret', async () => {
    expect(await (await fetch(base)).json()).toEqual({ open: true, reason: null })
    settings.signup_mode = 'waitlist'
    expect(await (await fetch(base)).json()).toEqual({ open: false, reason: 'waitlist' })
    settings.signup_mode = 'capped'; settings.max_riders = 3
    expect(await (await fetch(base)).json()).toEqual({ open: true, reason: null }) // r1 + r2; the owner and a removed rider don't count
    settings.max_riders = 2
    expect(await (await fetch(base)).json()).toEqual({ open: false, reason: 'full' })
    settings.signup_mode = 'open'; db = null
    expect(await (await fetch(base)).json()).toEqual({ open: false, reason: 'waitlist' })
  })

  it('stays shut without the captcha secret', async () => {
    secret = undefined
    server.close(); await start()
    expect(await (await fetch(base)).json()).toEqual({ open: false, reason: 'waitlist' })
    expect((await post({ email: 'new@example.com', ...ok })).status).toBe(409)
  })

  it('invites a new rider, back to the app, after the captcha passes', async () => {
    const r = await post({ email: ' New@Example.com ', ...ok })
    expect(await r.json()).toEqual({ sent: true })
    expect(verified).toEqual([['https://challenges.cloudflare.com/turnstile/v0/siteverify', 'turnstile-secret', 'tok']])
    expect(db.calls).toEqual(['invite new@example.com https://app.test/athlete', 'grant id-new@example.com base beta keep + grant id-new@example.com base thanks keep'])
  })

  it('answers the same for existing, invited and removed accounts, so accounts can\'t be found out', async () => {
    for (const email of ['member@example.com', 'invited@example.com', 'removed@example.com']) {
      expect(await (await post({ email, ...ok })).json()).toEqual({ sent: true })
    }
    expect(db.calls).toEqual(['link member@example.com false https://app.test/athlete', 'invite invited@example.com https://app.test/athlete', 'grant id-invited@example.com base beta keep + grant id-invited@example.com base thanks keep'])
  })

  it('refuses a bad email, no agreement, a failed captcha, and sign-up while shut or full', async () => {
    expect((await post({ email: 'nope', ...ok })).status).toBe(400)
    expect((await post({ email: 'new@example.com', agree: false, captchaToken: 'tok' })).status).toBe(400)
    captchaOk = false
    expect((await post({ email: 'new@example.com', ...ok })).status).toBe(400)
    captchaOk = true
    settings.signup_mode = 'capped'; settings.max_riders = 2
    const full = await post({ email: 'new@example.com', ...ok })
    expect(full.status).toBe(409)
    expect(await full.json()).toMatchObject({ waitlist: true, error: expect.stringMatching(/full/) })
    expect(db.calls).toEqual([])
  })
})
