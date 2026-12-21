import { startConnect } from './oauthConnect'
import { apiFetch } from './apiFetch'

// Garmin Connect, the official API (CIQ-39). The server holds the tokens; Garmin pushes each
// new activity to the server, which saves it to `activities` (source 'garmin').

// { connected, configured, name, connectedAt, activities }. Throws when the server can't be reached.
export async function getGarminStatus() {
  const r = await apiFetch('/api/garmin/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Leaves the app for Garmin Connect's consent screen (see oauthConnect.js).
export function connectGarmin() {
  return startConnect('garmin')
}

// Ends the registration at Garmin and deletes the rides saved from Garmin.
export async function disconnectGarmin() {
  const r = await apiFetch('/api/garmin/disconnect', { method: 'POST' }).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(body.error || 'Could not disconnect Garmin Connect')
}
