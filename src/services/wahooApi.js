import { startConnect } from './oauthConnect'
import { apiFetch } from './apiFetch'
import { ridesChanged } from './ridesApi'

// Wahoo (CIQ-149). The server holds the tokens; Wahoo's webhook sends each new workout to the
// server, which saves the ride to `activities` (source 'wahoo'). Sync now (and the first sync
// after connecting) reads the workouts list for anything the webhook missed.

// { connected, configured, name, connectedAt }. Throws when the server can't be reached.
export async function getWahooStatus() {
  const r = await apiFetch('/api/wahoo/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Leaves the app for Wahoo's consent screen (see oauthConnect.js).
export function connectWahoo() {
  return startConnect('wahoo')
}

// Ends CadenceIQ's access at Wahoo and deletes the rides saved from Wahoo.
export async function disconnectWahoo() {
  const r = await apiFetch('/api/wahoo/disconnect', { method: 'POST' }).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(body.error || 'Could not disconnect Wahoo')
  ridesChanged()
}

// Saves the rides since a few days before the newest saved one (90 days the first time).
// → { connected, saved }. Throws with a message to show.
export async function syncWahooNow() {
  const r = await apiFetch('/api/wahoo/sync', { method: 'POST' }).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(body.error || "Can't reach the CadenceIQ server")
  if (body.saved) ridesChanged()
  return body
}
