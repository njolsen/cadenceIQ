'use strict'

// Invite-only testers (CIQ-28). The owner (a row in app_admins) invites riders by email or by
// a link they send themselves, sees who has joined, and removes or restores a tester. Needs
// the service key (Supabase's auth admin API). Supabase's own public sign-up stays off: riders
// come in by invite or, when the owner switches it on here, by signing up on the landing page
// (signup.cjs, CIQ-95); either way up to the same limit, max_riders in app_settings. Removing a tester blocks sign-in (a ban, so it can be undone), signs out their
// sessions within the hour, and drops their Whoop / Strava / Google tokens so the nightly job
// stops syncing them; their data is kept.
//
// Never log emails, invite links or tokens: invite links sign the tester in.

const express = require('express')
const { getAdmin, forgetUser } = require('./supabaseAdmin.cjs')
const { grantBeta, MODES, allUsers, isRemoved, adminIds, activeRiders, loadSignupSettings, saveSignupSettings } = require('./riders.cjs')
const { JOBS, TIER_JOBS, jobModel, spendByJob, spendByTier, loadCoachSettings, saveCoachSettings, periodStarts } = require('./coachLimits.cjs')
const stravaWebhook = require('./stravaWebhook.cjs')
const garminPush = require('./garminPush.cjs')
const garmin = require('./garmin.cjs')
const { stravaCapacity, stravaWaiting } = require('./stravaCapacity.cjs')

const SYNCED = ['strava', 'whoop', 'oura']    // the providers the nightly job syncs (jobs/sync.cjs)
const SYNC_HISTORY_DAYS = 21
const FOREVER = '876000h' // Supabase bans for a duration: 100 years
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const ACTIVE_DAYS = 30      // involvement window on the Testers card (CIQ-159)
const MAX_GRANT_DAYS = 3 * 365

const fail = (res, status, error) => res.status(status).json({ error })

async function isAdmin(db, userId) {
  const { data, error } = await db.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`Couldn't check admin rights (${error.message})`)
  return Boolean(data)
}

// auth user + profile → what the Testers card shows.
function tester(u, profile, admins, extra = {}) {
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
    ...extra,
  }
}

// What the owner sees to judge a tester's tier (CIQ-159), per rider id: their tier in force, their
// beta grant (the picker edits it), and how involved they've been in the last ACTIVE_DAYS days:
// days the Overview was opened (a schedule_days row with a readiness snapshot; only ids and dates
// are read, never what's in it) and feedback sent (counted, not read).
async function tiersAndInvolvement(db, ids) {
  const { currentTier, grantEndsOn } = await import('../src/lib/tiers.js')
  const { toIsoDate } = await import('../src/lib/dates.js')
  const since = new Date(Date.now() - ACTIVE_DAYS * 86400000)
  const [grants, days, notes] = await Promise.all([
    db.from('entitlements').select('user_id, tier, source, starts_at, ends_at').in('user_id', ids),
    db.from('schedule_days').select('user_id, date').in('user_id', ids).gte('date', toIsoDate(since)).lte('date', toIsoDate(new Date())).not('readiness', 'is', null),
    db.from('feedback').select('user_id').in('user_id', ids).gte('created_at', since.toISOString()),
  ])
  const failed = [grants, days, notes].find(r => r.error)
  if (failed) throw new Error(`Couldn't read tiers and activity (${failed.error.message})`)
  return new Map(ids.map(id => {
    const mine = grants.data.filter(g => g.user_id === id)
    const beta = mine.find(g => g.source === 'beta')
    const thanks = mine.find(g => g.source === 'thanks')
    return [id, {
      tier: currentTier(mine),
      grant: beta ? { tier: beta.tier, endsOn: grantEndsOn(beta.ends_at) } : null,
      thanks: thanks ? { tier: thanks.tier, endsOn: grantEndsOn(thanks.ends_at) } : null,
      activeDays: days.data.filter(r => r.user_id === id).length, // one row per rider per date
      feedback: notes.data.filter(r => r.user_id === id).length,
    }]
  }))
}

// getDb: the service-key client (tests pass a fake). captcha: whether the server has the
// Turnstile secret that sign-up needs (without it, capped / open still take waitlist emails only).
function adminRouter({
  frontendOrigin, getDb = getAdmin, captcha = Boolean(process.env.TURNSTILE_SECRET_KEY),
  coachKey = process.env.ANTHROPIC_API_KEY, env = process.env,
}) {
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
      const ids = users.map(u => u.id)
      const [{ data: profiles, error }, admins, settings, extras] = await Promise.all([
        req.db.from('profiles').select('id, first_name, last_name').in('id', ids),
        adminIds(req.db),
        loadSignupSettings(req.db),
        tiersAndInvolvement(req.db, ids),
      ])
      if (error) throw new Error(error.message)
      const byId = new Map(profiles.map(p => [p.id, p]))
      const list = users.map(u => tester(u, byId.get(u.id), admins, extras.get(u.id)))
        .sort((a, b) => Number(b.admin) - Number(a.admin) || (a.invitedAt ?? a.joinedAt ?? '').localeCompare(b.invitedAt ?? b.joinedAt ?? ''))
      res.json({ testers: list, max: settings.maxRiders })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  // { email, send: true } emails Supabase's invite; send: false returns the link to send yourself.
  router.post('/invite', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    if (!EMAIL.test(email)) return fail(res, 400, 'Enter an email address')
    try {
      const [users, admins, { maxRiders }] = await Promise.all([allUsers(req.db), adminIds(req.db), loadSignupSettings(req.db)])
      const existing = users.find(u => u.email?.toLowerCase() === email)
      if (existing && isRemoved(existing)) return fail(res, 409, 'That rider was removed: restore them instead')
      if (existing && (existing.email_confirmed_at || existing.last_sign_in_at)) return fail(res, 409, 'That rider already has an account')
      if (activeRiders(users, admins, existing?.id) >= maxRiders) return fail(res, 409, `The beta is full (${maxRiders} riders). Remove one or raise the limit first`)

      const redirectTo = `${frontendOrigin}/athlete`
      // Every tester starts on Base until the beta ends (CIQ-159). The invite stands without it:
      // the answer says so and the owner sets it in the list.
      const grant = id => grantBeta(req.db, id).then(() => ({}), err => {
        console.error('Beta grant failed:', err.message)
        return { grantFailed: true }
      })
      if (req.body?.send) {
        const { data, error } = await req.db.auth.admin.inviteUserByEmail(email, { redirectTo })
        if (error) {
          if (error.status === 429) return fail(res, 429, "Supabase's free email limit was hit (a few emails an hour). Copy the invite link instead and send it yourself")
          throw new Error(error.message)
        }
        return res.json({ sent: true, ...(await grant(data?.user?.id)) })
      }
      const { data, error } = await req.db.auth.admin.generateLink({ type: 'invite', email, options: { redirectTo } })
      if (error) throw new Error(error.message)
      res.json({ link: data.properties.action_link, ...(await grant(data?.user?.id)) })
    } catch (err) {
      console.error('Supabase invite failed:', err.message)
      fail(res, 502, `Couldn't invite: ${err.message}`)
    }
  })

  // The sign-up switch (CIQ-95): { mode, maxRiders, riders, captcha }.
  router.get('/signup', async (req, res) => {
    try {
      const [settings, users, admins] = await Promise.all([loadSignupSettings(req.db), allUsers(req.db), adminIds(req.db)])
      res.json({ ...settings, riders: activeRiders(users, admins), captcha })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  router.post('/signup', async (req, res) => {
    const mode = req.body?.mode
    const maxRiders = Number(req.body?.maxRiders)
    if (!MODES.includes(mode)) return fail(res, 400, 'Choose waitlist, capped or open')
    if (!Number.isInteger(maxRiders) || maxRiders < 1 || maxRiders > 10000) return fail(res, 400, 'The limit is a whole number from 1 to 10,000')
    try {
      await saveSignupSettings(req.db, { mode, maxRiders })
      res.json({ mode, maxRiders, captcha })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  // The AI coach's switch and spending guards (CIQ-70): { enabled, dailyCap, monthlyLimitUsd,
  // keySet, models, peakModels, spentUsd, byJob, byTier } (spentUsd = this month so far; models =
  // each job's model and effort, CIQ-151; peakModels = Peak's own, CIQ-160; byJob = this month's
  // calls, cost and tokens per job, cache reads apart; byTier = calls, cost and riders per tier).
  // Off and $0 until the owner changes them (CIQ-75).
  router.get('/coach', async (req, res) => {
    try {
      const settings = await loadCoachSettings(req.db)
      const { data, error } = await req.db.from('coach_usage')
        .select('user_id, job, tier, handover, cost_usd, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens')
        .gte('created_at', periodStarts().month)
      if (error) throw new Error(`Couldn't read coach usage (${error.message})`)
      const spentUsd = Math.round(data.reduce((s, r) => s + Number(r.cost_usd), 0) * 100) / 100
      const models = Object.fromEntries(Object.entries(JOBS).map(([job, j]) => [job, { model: jobModel(job, env), effort: j.effort }]))
      const peakModels = Object.fromEntries(Object.keys(TIER_JOBS.peak).map(job => [job, jobModel(job, env, 'peak')]))
      res.json({ ...settings, keySet: Boolean(coachKey), models, peakModels, spentUsd, byJob: spendByJob(data), byTier: spendByTier(data) })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  router.post('/coach', async (req, res) => {
    const enabled = req.body?.enabled
    const dailyCap = Number(req.body?.dailyCap)
    const monthlyLimitUsd = Number(req.body?.monthlyLimitUsd)
    if (typeof enabled !== 'boolean') return fail(res, 400, 'Say whether the coach is on')
    if (!Number.isInteger(dailyCap) || dailyCap < 0 || dailyCap > 200) return fail(res, 400, 'The daily cap is a whole number from 0 to 200')
    if (!Number.isFinite(monthlyLimitUsd) || monthlyLimitUsd < 0 || monthlyLimitUsd > 1000) return fail(res, 400, 'The monthly limit is from $0 to $1,000')
    try {
      await saveCoachSettings(req.db, { enabled, dailyCap, monthlyLimitUsd })
      res.json({ enabled, dailyCap, monthlyLimitUsd })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  // Remove / restore a tester. Admins (the owner) can't be removed here.
  // Is the nightly sync working? (CIQ-33) When it last ran (stale after STALE_HOURS: GitHub
  // turns scheduled runs off after 60 days without a push), and every connection whose sync
  // has failed ALERT_NIGHTS+ runs in a row, by rider id (the card shows the tester's name).
  router.get('/sync-health', async (req, res) => {
    try {
      const { failStreaks, alerting, isStale } = await import('../src/lib/syncHealth.js')
      const since = new Date(Date.now() - SYNC_HISTORY_DAYS * 86400000).toISOString()
      const [runs, latest, tokens] = await Promise.all([
        req.db.from('sync_runs').select('user_id, provider, status, started_at, error').gte('started_at', since),
        req.db.from('sync_runs').select('started_at').order('started_at', { ascending: false }).limit(1),
        req.db.from('integration_tokens').select('user_id, provider').in('provider', SYNCED),
      ])
      const failed = [runs, latest, tokens].find(r => r.error)
      if (failed) throw new Error(`Couldn't read the sync runs (${failed.error.message})`)
      const lastRunAt = latest.data.map(r => r.started_at).sort().pop() ?? null
      const live = new Set(tokens.data.map(t => `${t.user_id}|${t.provider}`))
      const failing = alerting(failStreaks(runs.data)).filter(f => live.has(`${f.userId}|${f.provider}`))
      res.json({ lastRunAt, stale: isStale(lastRunAt), connections: tokens.data.length, failing })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  // Strava's athlete limit (CIQ-140): connections used / STRAVA_ATHLETE_LIMIT, and how many riders
  // asked to be told when it opens.
  router.get('/strava-capacity', async (req, res) => {
    try {
      const [{ limit, used, full }, waiting] = await Promise.all([stravaCapacity(req.db), stravaWaiting(req.db)])
      res.json({ limit, used, full, waiting })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  // Strava live updates (CIQ-97): is the app's one webhook subscription pointed at this site,
  // and Turn on (Strava checks our verify token while this waits).
  router.get('/strava-webhook', async (req, res) => {
    try { res.json(await stravaWebhook.subscriptionStatus(frontendOrigin)) } catch (err) { fail(res, 502, err.message) }
  })
  router.post('/strava-webhook', async (req, res) => {
    try { res.json(await stravaWebhook.subscribe(frontendOrigin)) } catch (err) { fail(res, 502, err.message) }
  })

  // The addresses Garmin pushes to (CIQ-39): the owner enters them in Garmin's endpoint
  // configuration. They hold the push secret, so only admins see them.
  router.get('/garmin-push', (req, res) => {
    res.json({ configured: garmin.configured(), urls: garminPush.pushUrls(frontendOrigin), redirectUri: process.env.GARMIN_REDIRECT_URI || null })
  })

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
  // A tester's tier (CIQ-159): { tier: 'free' | 'base' | 'peak', endsOn: 'YYYY-MM-DD' }. Sets
  // their beta grant; Free removes it (the grant only: nothing of theirs is deleted). Other
  // grants (the thank-you year after the beta, paid, given by CadenceIQ) aren't touched here.
  router.post('/testers/:id/tier', async (req, res) => {
    const id = req.params.id
    const tier = req.body?.tier
    const endsOn = String(req.body?.endsOn ?? '')
    if (!['free', 'base', 'peak'].includes(tier)) return fail(res, 400, 'Choose Free, Base or Peak')
    const { toIsoDate } = await import('../src/lib/dates.js')
    const { grantEnd } = await import('../src/lib/tiers.js')
    const today = toIsoDate(new Date())
    const latest = toIsoDate(new Date(Date.now() + MAX_GRANT_DAYS * 86400000))
    if (tier !== 'free' && (!DATE.test(endsOn) || endsOn <= today || endsOn > latest)) return fail(res, 400, 'Pick an end date after today and within 3 years')
    try {
      if (id === req.userId || (await isAdmin(req.db, id))) return fail(res, 400, "The owner's own plan isn't set here: use View as")
      const users = await allUsers(req.db)
      if (!users.some(u => u.id === id)) return fail(res, 404, 'No such tester')
      const q = req.db.from('entitlements')
      const { error } = tier === 'free'
        ? await q.delete().eq('user_id', id).eq('source', 'beta')
        : await q.upsert({ user_id: id, tier, source: 'beta', ends_at: grantEnd(endsOn), updated_at: new Date().toISOString() }, { onConflict: 'user_id,source' })
      if (error) throw new Error(`Couldn't save their tier (${error.message})`)
      res.json({ ok: true })
    } catch (err) {
      fail(res, 502, err.message)
    }
  })

  router.post('/testers/:id/remove', (req, res) => setRemoved(req, res, true))
  router.post('/testers/:id/restore', (req, res) => setRemoved(req, res, false))

  return router
}

module.exports = { adminRouter }
