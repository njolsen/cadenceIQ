import { apiFetch } from './apiFetch'
import { webOrigin } from '../lib/native'

// Apple Watch through the rider's iPhone Shortcut (CIQ-168): the Shortcut posts each morning's
// Apple Health values to /api/apple/health with the rider's key; these are the rider's own calls.

const failed = async (r, fallback) => {
  const body = r ? await r.json().catch(() => ({})) : {}
  return new Error(body.error || fallback)
}

// { connected, configured, connectedAt, lastDay }. Throws when the server can't be reached.
export async function getAppleStatus() {
  const r = await apiFetch('/api/apple/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// A new key for the Shortcut; the old one stops working. The key is shown once.
export async function createAppleKey() {
  const r = await apiFetch('/api/apple/key', { method: 'POST' }).catch(() => null)
  if (!r?.ok) throw await failed(r, "Couldn't make a key")
  return (await r.json()).key
}

// The key stops working; days already saved stay.
export async function disconnectApple() {
  const r = await apiFetch('/api/apple/disconnect', { method: 'POST' }).catch(() => null)
  if (!r?.ok) throw await failed(r, "Couldn't disconnect Apple Watch")
}

// Where the Shortcut sends the days.
export const appleHealthUrl = () => `${webOrigin()}/api/apple/health`
