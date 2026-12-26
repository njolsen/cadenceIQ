import { apiFetch } from './apiFetch'
import { NATIVE } from '../lib/native'

// Starts a Whoop or Strava login. The server needs to know which rider is connecting, so
// the request carries the Supabase session; the server answers with the provider's login
// page and this leaves the app for it. The provider sends the rider back to
// /athlete?<provider>=connected (or ?<provider>_error=…). Throws with a message to show.
// In the iPhone app a provider's login can't come back to the app (the callback's cookie lives on
// the site), so apps are connected on the site and show up in the app too (CIQ-204).
export const CONNECT_ON_WEB = 'Connect apps on cadenceiqcycling.com in a browser: they show up here too.'
export async function startConnect(provider) {
  if (NATIVE) throw new Error(CONNECT_ON_WEB)
  const r = await apiFetch(`/api/${provider}/connect`, { method: 'POST' })
  const body = await r.json().catch(() => ({}))
  if (!r.ok || !body.url) throw new Error(body.error || "Can't reach the CadenceIQ server")
  window.location.href = body.url
}
