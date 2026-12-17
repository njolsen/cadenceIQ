import { startConnect } from './oauthConnect'
import { apiFetch } from './apiFetch'

// Oura Ring (CIQ-170). The server holds the tokens and saves each day (readiness, sleep, HRV,
// resting heart rate, calories) to recovery_days with source 'oura'; the browser only asks it to.

// { connected, configured, connectedAt } (Oura's daily scope gives no name). Throws when the server can't be reached.
export async function getOuraStatus() {
  const r = await apiFetch('/api/oura/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Leaves the app for Oura's consent screen (see oauthConnect.js).
export function connectOura() {
  return startConnect('oura')
}

// Fired on window after a disconnect, so the Athlete page and Settings agree.
export const OURA_DISCONNECTED = 'ciq:oura-disconnected'

// Gives up CadenceIQ's access at Oura. Saved days stay.
export async function disconnectOura() {
  const r = await apiFetch('/api/oura/disconnect', { method: 'POST' }).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(body.error || 'Could not disconnect Oura')
  window.dispatchEvent(new Event(OURA_DISCONNECTED))
}

// Asks the server to save the days since the newest saved one (180 days the first time).
// → { connected, saved }. Throws with a message to show.
export async function syncOuraDaysNow() {
  const r = await apiFetch('/api/oura/sync', { method: 'POST' }).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(body.error || "Can't reach the CadenceIQ server")
  return body
}
