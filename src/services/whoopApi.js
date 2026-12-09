import { startConnect } from './oauthConnect'

// All requests go through the Vite proxy → Express server on :3001

export async function getWhoopStatus() {
  const r = await fetch('/api/whoop/status')
  if (!r.ok) return { connected: false }
  return r.json()
}

// Leaves the app for Whoop's login page (see oauthConnect.js). Throws with a message to show.
export function connectWhoop() {
  return startConnect('whoop')
}

export async function disconnectWhoop() {
  const r = await fetch('/api/whoop/disconnect', { method: 'POST' })
  return r.json()
}

export async function getWhoopRecovery() {
  const r = await fetch('/api/whoop/recovery')
  if (!r.ok) throw new Error(`Whoop recovery error ${r.status}`)
  return r.json()
}
