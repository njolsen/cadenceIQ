import { apiFetch } from './apiFetch'

// One-click unsubscribe from the weekly parts email (CIQ-254): the link's token, posted to the
// public route (server/unsubscribe.cjs). → true when this link turned it off, false when the link
// was unknown, expired or already used. Throws when the server couldn't answer.
export async function unsubscribe(token) {
  const res = await apiFetch('/api/email/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ t: token }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Couldn’t turn the email off. Try again')
  return body.off === true
}

// The token from the address (/unsubscribe#<token>), then taken out of it, so it isn't kept in
// the browser's history or sent anywhere in a Referer.
export function takeToken(location = window.location, history = window.history) {
  const t = decodeURIComponent((location.hash || '').replace(/^#/, ''))
  if (t) history.replaceState(null, '', location.pathname)
  return /^[\w-]+\.[\w-]+\.[\w-]+$/.test(t) ? t : null
}
