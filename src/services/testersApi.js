import { supabase } from './supabase'
import { apiFetch } from './apiFetch'

// Invite-only testers (CIQ-28): the owner's Testers card in Settings. Whether this rider is an
// admin comes from app_admins (a rider can read only their own row); the rest goes through
// the server (/api/admin), which holds the service key Supabase's auth admin API needs.

export async function isAdmin(userId) {
  if (!supabase || !userId) return false
  const { data, error } = await supabase.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`Couldn't check admin rights (${error.message})`)
  return Boolean(data)
}

async function call(path, body) {
  let res
  try {
    res = await apiFetch(`/api/admin${path}`, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
  } catch {
    throw new Error("Can't reach the CadenceIQ server")
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || `The server answered ${res.status}`)
  return json
}

// → { testers: [{ id, email, name, admin, invitedAt, joinedAt, lastSignInAt, removed, tier, grant: { tier, endsOn } | null, activeDays, feedback }], max }
export const loadTesters = () => call('/testers')
// send: true → Supabase emails the invite ({ sent }); false → { link } to send yourself.
export const inviteTester = (email, send) => call('/invite', { email, send })
export const removeTester = id => call(`/testers/${id}/remove`, {})
export const restoreTester = id => call(`/testers/${id}/restore`, {})

// The sign-up switch (CIQ-95): → { mode: 'waitlist' | 'capped' | 'open', maxRiders, riders, captcha }
export const loadSignupSettings = () => call('/signup')
export const saveSignupSettings = (mode, maxRiders) => call('/signup', { mode, maxRiders })

// The AI coach's switch and spend (CIQ-70 / CIQ-151): → { enabled, dailyCap, monthlyLimitUsd, keySet,
// spentUsd, models: { job: { model, effort } }, byJob: { job: { calls, costUsd, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens } } }
export const loadCoachSpend = () => call('/coach')

// Is the nightly sync working? (CIQ-33) → { lastRunAt, stale, connections, failing: [{ userId, provider, nights, lastError, lastOkAt }] }
export const loadSyncHealth = () => call('/sync-health')

// Strava live updates (CIQ-97): → { configured, subscribed, ours, callbackUrl }; turning on makes the subscription.
// Strava connections used / limit and riders waiting (CIQ-140).
export const loadStravaCapacity = () => call('/strava-capacity')
export const loadStravaWebhook = () => call('/strava-webhook')
export const turnOnStravaWebhook = () => call('/strava-webhook', {})
export const loadGarminPush = () => call('/garmin-push')

// A tester's tier (CIQ-159): sets their beta grant; 'free' removes it. endsOn 'YYYY-MM-DD'.
export const setTesterTier = (id, tier, endsOn) => call(`/testers/${id}/tier`, { tier, endsOn })
