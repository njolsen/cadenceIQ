import { startConnect } from './oauthConnect'
import { apiFetch } from './apiFetch'

// All requests go through apiFetch (the rider's session) to the CadenceIQ API

// { connected, configured, name, connectedAt }. Throws when the server can't be reached.
export async function getWhoopStatus() {
  const r = await apiFetch('/api/whoop/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Settings and the Athlete page each show Whoop's state; a disconnect in one tells the other.
export const WHOOP_DISCONNECTED = 'ciq:whoop-disconnected'

// Leaves the app for Whoop's login page (see oauthConnect.js). Throws with a message to show.
export function connectWhoop() {
  return startConnect('whoop')
}

export async function disconnectWhoop() {
  const r = await apiFetch('/api/whoop/disconnect', { method: 'POST' }).catch(() => null)
  if (!r?.ok) throw new Error('Could not disconnect Whoop')
  window.dispatchEvent(new Event(WHOOP_DISCONNECTED))
}

export async function getWhoopRecovery() {
  const r = await apiFetch('/api/whoop/recovery')
  if (!r.ok) throw new Error(`Whoop recovery error ${r.status}`)
  return r.json()
}

// Daily recovery, sleep and cycles for the Health charts, or null when Whoop can't be read.
export async function getWhoopHistory(days) {
  const r = await apiFetch(`/api/whoop/history?${new URLSearchParams({ days })}`).catch(() => null)
  const h = r?.ok ? await r.json().catch(() => null) : null
  return h ? { recovery: h.recovery ?? [], sleep: h.sleep ?? [], cycles: h.cycles ?? [] } : null
}
