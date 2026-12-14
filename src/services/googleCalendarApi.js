import { startConnect } from './oauthConnect'
import { apiFetch } from './apiFetch'
import { localDayRange } from '../sections/athlete/overview/calendarBlocks'

// Google Calendar, read only (CIQ-20). The server holds the tokens; the app asks for the
// busy events for today and the next 7 days and turns them into schedule blocks (overview/calendarBlocks.js).

// { connected, configured, name, connectedAt }. Throws when the server can't be reached.
export async function getGoogleStatus() {
  const r = await apiFetch('/api/google/status')
  if (!r.ok) throw new Error("Can't reach the CadenceIQ server")
  return r.json()
}

// Settings and the Athlete page each show the connection; a disconnect in one tells the other.
export const GOOGLE_DISCONNECTED = 'ciq:google-disconnected'

// Leaves the app for Google's consent screen (see oauthConnect.js). Throws with a message to show.
export function connectGoogle() {
  return startConnect('google')
}

export async function disconnectGoogle() {
  const r = await apiFetch('/api/google/disconnect', { method: 'POST' }).catch(() => null)
  if (!r?.ok) throw new Error('Could not disconnect Google Calendar')
  window.dispatchEvent(new Event(GOOGLE_DISCONNECTED))
}

// Busy events for `days` local days from date (CIQ-127: today and the next 7):
// [{ id, title, start, end }]. Throws with a message to show.
export async function fetchDayEvents(date, days = 1) {
  const r = await apiFetch(`/api/google/events?${new URLSearchParams(localDayRange(date, days))}`).catch(() => null)
  const body = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(body.error || "Can't reach the CadenceIQ server")
  return body.events ?? []
}
