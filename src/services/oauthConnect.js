import { apiFetch } from './apiFetch'

// Starts a Whoop or Strava login. The server needs to know which rider is connecting, so
// the request carries the Supabase session; the server answers with the provider's login
// page and this leaves the app for it. The provider sends the rider back to
// /athlete?<provider>=connected (or ?<provider>_error=…). Throws with a message to show.
export async function startConnect(provider) {
  const r = await apiFetch(`/api/${provider}/connect`, { method: 'POST' })
  const body = await r.json().catch(() => ({}))
  if (!r.ok || !body.url) throw new Error(body.error || "Can't reach the CadenceIQ server")
  window.location.href = body.url
}
